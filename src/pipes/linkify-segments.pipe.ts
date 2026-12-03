import { Pipe, PipeTransform } from '@angular/core';

export interface LinkifiedSegment {
  text: string;
  url?: string;
}

const URL_REGEX = /(https?:\/\/[^\s)<>]+)/g;

@Pipe({
  name: 'linkifySegments',
  pure: true,
})
export class LinkifySegmentsPipe implements PipeTransform {
  transform(value: string | null | undefined): LinkifiedSegment[] {
    if (!value) return [];
    const segments: LinkifiedSegment[] = [];
    let lastIndex = 0;

    for (const match of value.matchAll(URL_REGEX)) {
      const start = match.index ?? 0;
      if (start > lastIndex) {
        segments.push({ text: value.slice(lastIndex, start) });
      }
      let url = match[0];
      let trailing = '';
      while (/[.,;:!?]$/.test(url)) {
        trailing = url.slice(-1) + trailing;
        url = url.slice(0, -1);
      }
      segments.push({ text: url, url });
      if (trailing) {
        segments.push({ text: trailing });
      }
      lastIndex = start + match[0].length;
    }

    if (lastIndex < value.length) {
      segments.push({ text: value.slice(lastIndex) });
    }
    return segments;
  }
}
