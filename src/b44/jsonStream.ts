// Streaming splitter for the DASKIP catalog file
// {"kind":…,"name":…,"generated":…,"channels":[{…},…],"movies":[…],"series":[…]}
// It never builds one giant string: each array element is cut out and parsed on its own,
// so a 340,000-entry catalog fits into memory on phones and TV boxes.

export type ArrayName = 'channels' | 'movies' | 'series';

export class CatalogSplitter {
  private depth = 0;
  private inString = false;
  private escape = false;
  private keyCapture: string | null = null; // capturing a key at depth 1
  private lastKey = '';
  private current: ArrayName | null = null; // array we are inside (depth 2)
  private element = ''; // text of the element being collected (depth >= 3)
  private collecting = false;
  meta: Record<string, string> = {};
  private metaValue: string | null = null;

  constructor(private onItem: (array: ArrayName, item: any) => void, private onArrayEnd?: (array: ArrayName) => void) {}

  push(chunk: string) {
    let start = this.collecting ? 0 : -1;
    for (let i = 0; i < chunk.length; i++) {
      const c = chunk.charCodeAt(i);
      if (this.inString) {
        if (this.escape) {
          this.escape = false;
          if (this.keyCapture !== null) this.keyCapture += chunk[i];
          else if (this.metaValue !== null) this.metaValue += chunk[i];
        } else if (c === 92 /* \ */) {
          this.escape = true;
          if (this.keyCapture !== null) this.keyCapture += chunk[i];
          else if (this.metaValue !== null) this.metaValue += chunk[i];
        }
        else if (c === 34 /* " */) {
          this.inString = false;
          if (this.keyCapture !== null) {
            this.lastKey = this.keyCapture;
            this.keyCapture = null;
          } else if (this.metaValue !== null) {
            this.meta[this.lastKey] = this.metaValue;
            this.metaValue = null;
          }
        } else if (this.keyCapture !== null) this.keyCapture += chunk[i];
        else if (this.metaValue !== null) this.metaValue += chunk[i];
        continue;
      }
      switch (c) {
        case 34: // "
          this.inString = true;
          if (this.depth === 1) {
            // a key (after { or ,) or a string value (after :) at the top level
            if (this.expectValue) {
              this.metaValue = '';
              this.expectValue = false;
            } else this.keyCapture = '';
          }
          break;
        case 58: // :
          if (this.depth === 1) this.expectValue = true;
          break;
        case 44: // ,
          if (this.depth === 1) this.expectValue = false;
          break;
        case 123: // {
        case 91: // [
          this.depth++;
          if (this.depth === 2 && c === 91 && this.depth === 2) {
            this.expectValue = false;
            this.current = (['channels', 'movies', 'series'] as const).includes(this.lastKey as ArrayName) ? (this.lastKey as ArrayName) : null;
          } else if (this.depth === 3 && this.current) {
            this.collecting = true;
            start = i;
          }
          break;
        case 125: // }
        case 93: // ]
          if (this.depth === 3 && this.collecting && this.current) {
            this.element += chunk.slice(start, i + 1);
            this.collecting = false;
            start = -1;
            const text = this.element;
            this.element = '';
            try {
              this.onItem(this.current, JSON.parse(text));
            } catch {}
          } else if (this.depth === 2 && c === 93 && this.current) {
            const ended = this.current;
            this.current = null;
            this.onArrayEnd?.(ended);
          }
          this.depth--;
          break;
      }
    }
    if (this.collecting && start >= 0) this.element += chunk.slice(start);
  }

  private expectValue = false;
}
