import { describe, expect, it } from 'vitest';
import {
  customErrors,
  customFields,
  emptyTemplate,
  fieldLabel,
  placeholders,
  templateErrors,
  verifyPath,
} from './documents.models';
import { documentHtml, fill, fillPlain, paragraphs, renderPage } from './documents.render';

describe('documents models', () => {
  it('finds known, custom and unknown placeholders', () => {
    const r = placeholders(
      'Dear {{ student.name }}, {{custom.reason}} {{student.name}} {{nope}} {{custom.Bad}}',
    );
    expect(r.keys).toEqual(['student.name', 'custom.reason']);
    expect(r.bad).toEqual(['nope', 'custom.Bad']);
    expect(placeholders('open {{student.name').bad).toEqual(['{{']);
    expect(customFields('{{custom.a}}', '{{custom.b}} {{custom.a}}')).toEqual(['a', 'b']);
  });

  it('validates a template like the server', () => {
    expect(templateErrors(emptyTemplate())).toEqual([
      'Give the template a name.',
      'Give the certificate a heading.',
      'Write the certificate text.',
    ]);
    const t = { ...emptyTemplate(), name: 'X', title: 'T', body: 'Hi {{student.nam}}' };
    expect(templateErrors(t)[0]).toContain('Unknown placeholder {{student.nam}} in the text');
    expect(templateErrors({ ...t, body: 'Hi {{student.name}}' })).toEqual([]);
  });

  it('requires every custom value and labels fields', () => {
    expect(customErrors(['leaving_date', 'reason'], { reason: ' ok ' })).toEqual([
      'Fill in leaving date.',
    ]);
    expect(fieldLabel('leaving_date')).toBe('Leaving date');
    expect(verifyPath('green field', 'AB/C')).toBe('/verify/green%20field/AB%2FC');
  });
});

describe('documents rendering (demo)', () => {
  it('escapes template text and values and builds paragraphs', () => {
    const vars = { 'student.name': '<script>x</script>' };
    expect(fill('A & {{student.name}}', vars)).toBe('A &amp; &lt;script&gt;x&lt;/script&gt;');
    expect(paragraphs('one\ntwo\n\n three ', vars)).toBe('<p>one<br>two</p><p>three</p>');
    expect(fillPlain('{{student.name}}!', vars)).toBe('<script>x</script>!');
  });

  it('renders a page sized to the paper and stamps revoked copies', () => {
    const page = renderPage(
      { title: 'T', body: 'B', signatory: 'Principal', page_size: 'A5', orientation: 'landscape' },
      { school: 'S', contact: '' },
      { 'certificate.serial_no': 'CRT-1' },
      'http://x/verify/s/C',
      'C',
    );
    expect(page).toContain('width:210mm;height:148mm;page:A5-landscape');
    const doc = documentHtml([page, page], [true, false]);
    expect(doc.match(/REVOKED/g)?.length).toBe(1);
  });
});
