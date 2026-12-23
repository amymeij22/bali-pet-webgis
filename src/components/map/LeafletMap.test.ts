import { describe, expect, test } from 'vitest';
import { buildTooltipElement } from '@/components/map/LeafletMap';

describe('buildTooltipElement (XSS protection)', () => {
  test('renders malicious HTML strings as plain text without creating script/img nodes', () => {
    const xssTitle = '<img src=x onerror=alert(1)>Desa Kuta';
    const xssSub = '<script>alert("xss")</script>Pantai Kuta';
    const xssNote = '<svg onload=alert(2)>';

    const el = buildTooltipElement(xssTitle, [xssSub], xssNote);

    expect(el.querySelector('script')).toBeNull();
    expect(el.querySelector('img')).toBeNull();
    expect(el.querySelector('svg')).toBeNull();
    expect(el.textContent).toContain(xssTitle);
    expect(el.textContent).toContain(`• ${xssSub}`);
    expect(el.textContent).toContain(xssNote);
  });
});
