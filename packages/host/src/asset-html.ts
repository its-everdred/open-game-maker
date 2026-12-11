import {
  defaultTreeAdapter,
  html as htmlNamespace,
  parseFragment,
  serialize,
  type DefaultTreeAdapterTypes as Html,
} from 'parse5';
import { generate, ident, parse as parseCss, walk as walkCss, type CssNode } from 'css-tree';

type InlineStyle = { text: string; dispose(): void };
type Target = { id: string; image?: string; style?: { source: string; properties: string[] }; sheet?: string };

function hasResource(node: CssNode): boolean {
  let found = false;
  walkCss(node, (child) => {
    if (
      child.type === 'Url' ||
      (child.type === 'Atrule' && ident.decode(child.name).toLowerCase() === 'import') ||
      (child.type === 'Function' &&
        ['url', 'src', 'image', 'image-set', '-webkit-image-set', 'cross-fade', '-webkit-cross-fade'].includes(
          ident.decode(child.name).toLowerCase(),
        ))
    )
      found = true;
  });
  return found;
}

function separateStyle(source: string): { safe: string; properties: string[] } {
  const ast = parseCss(source, { context: 'declarationList', parseCustomProperty: true });
  if (ast.type !== 'DeclarationList') return { safe: source, properties: [] };
  const safe: string[] = [];
  const properties: string[] = [];
  ast.children.forEach((node) => {
    if (node.type === 'Declaration' && hasResource(node)) properties.push(ident.decode(node.property));
    else safe.push(generate(node));
  });
  return { safe: safe.join(';'), properties };
}

function sheetHasResource(source: string): boolean {
  return hasResource(parseCss(source, { parseCustomProperty: true }));
}

/** Keep parser-created image and style URLs inert until they have passed through the asset broker. */
export function installAssetHtml(rewriteStyle: (source: string, declarations: boolean) => Promise<InlineStyle>): {
  dispose(): void;
} {
  const proto = Element.prototype;
  const original = Object.getOwnPropertyDescriptor(proto, 'innerHTML');
  if (!original?.set || !original.get) throw new Error('HTML setter unavailable');
  const marker = `data-ogm-html-${Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('')}`;
  const disposers = new Set<() => void>();
  const finalizer =
    typeof FinalizationRegistry === 'undefined'
      ? undefined
      : new FinalizationRegistry<() => void>((release) => release());
  const retain = (element: Element, dispose: () => void) => {
    const release = () => {
      if (!disposers.delete(release)) return;
      finalizer?.unregister(release);
      dispose();
    };
    disposers.add(release);
    finalizer?.register(element, release, release);
  };
  const snapshot = (style: CSSStyleDeclaration): Map<string, [string, string]> => {
    const result = new Map<string, [string, string]>();
    for (let index = 0; index < style.length; index += 1) {
      const name = style.item(index);
      result.set(name, [style.getPropertyValue(name), style.getPropertyPriority(name)]);
    }
    return result;
  };
  let closed = false;
  let nextId = 0;
  const setter = function (this: Element, value: string | null) {
    const html = value === null ? '' : String(value);
    if (html.length > 4 * 1024 * 1024) throw new Error('HTML fragment too large');
    const context = defaultTreeAdapter.createElement(
      this.localName,
      (this.namespaceURI ?? htmlNamespace.NS.HTML) as htmlNamespace.NS,
      [],
    );
    const fragment = parseFragment(context, html, {});
    const targets: Target[] = [];
    let elements = 0;
    const walk = (parent: Html.ParentNode) => {
      for (const node of parent.childNodes) {
        if (!('tagName' in node)) continue;
        if (++elements > 20_000) throw new Error('HTML fragment has too many elements');
        const target: Target = { id: String(nextId++) };
        if (node.namespaceURI === 'http://www.w3.org/1999/xhtml') {
          const image = node.tagName === 'img' ? node.attrs.find((attr) => attr.name === 'src') : undefined;
          if (image) {
            target.image = image.value;
            node.attrs = node.attrs.filter((attr) => attr !== image);
          }
          const style = node.attrs.find((attr) => attr.name === 'style');
          if (style) {
            const split = separateStyle(style.value);
            if (split.properties.length) {
              target.style = { source: style.value, properties: split.properties };
              style.value = split.safe;
            }
          }
          if (node.tagName === 'style') {
            const text = node.childNodes.map((child) => ('value' in child ? child.value : '')).join('');
            if (sheetHasResource(text)) {
              target.sheet = text;
              node.childNodes = [];
            }
          }
        }
        if (target.image !== undefined || target.style !== undefined || target.sheet !== undefined) {
          node.attrs = node.attrs.filter((attr) => attr.name !== marker);
          node.attrs.push({ name: marker, value: target.id });
          targets.push(target);
        }
        walk(node);
        if ('content' in node) walk(node.content);
      }
    };
    walk(fragment);
    original.set!.call(this, targets.length ? serialize(fragment) : html);
    if (!targets.length) return;
    const elementsById = new Map<string, Element>();
    const roots: ParentNode[] = [this instanceof HTMLTemplateElement ? this.content : this];
    for (const root of roots) {
      for (const element of root.querySelectorAll(`[${marker}], template`)) {
        if (element instanceof HTMLTemplateElement) roots.push(element.content);
        const id = element.getAttribute(marker);
        element.removeAttribute(marker);
        if (id !== null) elementsById.set(id, element);
      }
    }
    for (const target of targets) {
      const element = elementsById.get(target.id);
      if (!element) continue;
      if (target.image !== undefined && element instanceof HTMLImageElement) element.src = target.image;
      const styled = element instanceof HTMLElement ? element : undefined;
      const baseline = styled ? snapshot(styled.style) : new Map<string, [string, string]>();
      for (const [source, declarations] of [
        [target.style?.source, true],
        [target.sheet, false],
      ] as const) {
        if (source === undefined) continue;
        void rewriteStyle(source, declarations)
          .then((css) => {
            if (closed || (!declarations && element.textContent !== '')) return css.dispose();
            if (declarations && styled && target.style) {
              const rewritten = parseCss(css.text, { context: 'declarationList', parseCustomProperty: true });
              if (rewritten.type !== 'DeclarationList') return css.dispose();
              const current = snapshot(styled.style);
              const changed = new Set<string>();
              for (const name of new Set([...baseline.keys(), ...current.keys()])) {
                const before = baseline.get(name);
                const after = current.get(name);
                if (before?.[0] !== after?.[0] || before?.[1] !== after?.[1]) changed.add(name);
              }
              rewritten.children.forEach((node) => {
                if (node.type !== 'Declaration') return;
                const property = ident.decode(node.property);
                if (!changed.has(property))
                  styled.style.setProperty(property, generate(node.value), node.important ? 'important' : '');
              });
              for (const property of changed) {
                const value = current.get(property);
                if (value) styled.style.setProperty(property, value[0], value[1]);
                else styled.style.removeProperty(property);
              }
            } else element.textContent = css.text;
            retain(element, css.dispose);
          })
          .catch(() => undefined);
      }
    }
  };
  Object.defineProperty(proto, 'innerHTML', { ...original, set: setter });
  return {
    dispose() {
      if (closed) return;
      closed = true;
      for (const dispose of disposers) dispose();
      disposers.clear();
      if (Object.getOwnPropertyDescriptor(proto, 'innerHTML')?.set === setter)
        Object.defineProperty(proto, 'innerHTML', original);
    },
  };
}
