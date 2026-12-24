import type { AdSlotConfig } from '../../../shared/types';
import { site } from './site';

type SlotName = keyof typeof site.ads.slots;

/** Returns AdSense unit markup, or '' when the slot is disabled or has no slot id yet. */
export function adHtml(name: SlotName, format: 'auto' | 'fluid' | 'autorelaxed' = 'auto'): string {
  const slot: AdSlotConfig = site.ads.slots[name];
  if (!site.ads.client || !slot.enabled || !slot.slotId) return '';
  const layout = format === 'fluid' ? ' data-ad-layout="in-article"' : '';
  return `<div class="ad ad-${name}"><ins class="adsbygoogle" style="display:block" data-ad-client="${site.ads.client}" data-ad-slot="${slot.slotId}" data-ad-format="${format}"${layout} data-full-width-responsive="true"></ins><script>(adsbygoogle=window.adsbygoogle||[]).push({});</script></div>`;
}
