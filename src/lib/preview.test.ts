import { FALLBACK_HTML, buildPreviewDoc, previewFor } from './preview';
import { ALL_TABS, blankFor, filterFiles, starterFor } from './workspace';

describe('buildPreviewDoc', () => {
  it('combines css, html and js in order', () => {
    const doc = buildPreviewDoc('<h1>Hi</h1>', 'h1{color:red}', 'console.log(1)');
    expect(doc.indexOf('<style>h1{color:red}</style>')).toBe(0);
    expect(doc).toContain('<h1>Hi</h1>');
    expect(doc.endsWith('<script>console.log(1)</script>')).toBe(true);
  });
  it('stops learner code closing our tags early', () => {
    const doc = buildPreviewDoc('', 'a{}</style><b>x', 'var s="</script><i>"');
    expect(doc).not.toContain('</style><b>');
    expect(doc).not.toContain('</script><i>');
  });
  it('sends console output to the page', () => expect(buildPreviewDoc('', '', '')).toContain('parent.postMessage'));
});

describe('previewFor', () => {
  it('uses the learner HTML when HTML is editable', () => {
    expect(previewFor({ html: '<p>mine</p>', css: '' }, ALL_TABS, '<p>tutor</p>')).toContain('<p>mine</p>');
  });
  it("shows the tutor's page when the class is CSS only", () => {
    const doc = previewFor({ css: 'p{color:red}' }, ['css'], '<p>tutor</p>');
    expect(doc).toContain('<p>tutor</p>');
    expect(doc).toContain('p{color:red}');
  });
  it('falls back when the tutor has not provided a page', () => expect(previewFor({ css: '' }, ['css'], '')).toContain(FALLBACK_HTML));
});

describe('workspace helpers', () => {
  it('starterFor and blankFor only include the allowed tabs', () => {
    expect(Object.keys(starterFor(['css']))).toEqual(['css']);
    expect(blankFor(['html', 'js'])).toEqual({ html: '', js: '' });
  });
  it('filterFiles drops code types the class does not allow and fills gaps', () => {
    expect(filterFiles({ html: '<b>x</b>', css: 'a{}', js: 'x' }, ['css'])).toEqual({ css: 'a{}' });
    expect(filterFiles({ css: 5 }, ['css', 'js'])).toEqual({ css: '', js: '' });
    expect(filterFiles(null, ['html'])).toEqual({ html: '' });
  });
});
