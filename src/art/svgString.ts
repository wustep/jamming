// A static drawing (no hooks) as SVG markup, for places that can't mount React: the server's link
// cards, which may not import react-dom/server. Function components are called, host elements are
// written out with React's camelCase attribute names put back into SVG's.

import { Fragment, isValidElement, type ReactNode } from "react";

/** SVG attributes that really are camelCase; every other camelCase prop is kebab-case in SVG. */
const CAMEL = new Set(["viewBox", "preserveAspectRatio", "patternUnits", "patternTransform", "gradientUnits", "gradientTransform", "baseFrequency", "numOctaves", "stdDeviation", "xChannelSelector", "yChannelSelector", "pathLength"]);

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function attrName(prop: string): string {
  if (prop === "className") return "class";
  if (CAMEL.has(prop)) return prop;
  return prop.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
}

function styleText(style: Record<string, unknown>): string {
  return Object.entries(style)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}:${v}`)
    .join(";");
}

/** What code that drives a drawing through its refs has set on one element. */
interface Posed {
  attrs: Record<string, string>;
  style: Record<string, string>;
}

/** The elements of a drawing that something holds a ref to, by that ref. */
export type Handles = Map<unknown, Posed>;

/**
 * Hand every ref in a drawing something to hold, as mounting it would: enough of an element for
 * attributes and styles to be set on. Pose the drawing, then pass the handles to svgString.
 */
export function mountRefs(node: ReactNode, into: Handles = new Map()): Handles {
  if (Array.isArray(node)) for (const n of node) mountRefs(n, into);
  if (!isValidElement(node)) return into;
  const props = node.props as Record<string, unknown> & { children?: ReactNode };
  if (typeof node.type === "function") return mountRefs((node.type as (p: unknown) => ReactNode)(props), into);
  if (typeof props.ref === "function") {
    const posed: Posed = { attrs: {}, style: {} };
    into.set(props.ref, posed);
    (props.ref as (el: unknown) => void)({ style: posed.style, setAttribute: (name: string, value: string) => void (posed.attrs[name] = value) });
  }
  return mountRefs(props.children, into);
}

export function svgString(node: ReactNode, handles?: Handles): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number" || typeof node === "bigint") return escape(String(node));
  if (Array.isArray(node)) return node.map((n) => svgString(n, handles)).join("");
  if (!isValidElement(node)) return "";
  const props = node.props as Record<string, unknown> & { children?: ReactNode };
  if (node.type === Fragment) return svgString(props.children, handles);
  if (typeof node.type === "function") return svgString((node.type as (p: unknown) => ReactNode)(props), handles);
  if (typeof node.type !== "string") return "";
  let attrs = node.type === "svg" ? ' xmlns="http://www.w3.org/2000/svg"' : "";
  const posed = props.ref ? handles?.get(props.ref) : undefined;
  const all = posed ? { ...props, ...posed.attrs, style: { ...(props.style as object | undefined), ...posed.style } } : props;
  for (const [k, v] of Object.entries(all)) {
    if (k === "children" || k === "key" || k === "ref" || v === undefined || v === null || v === false || typeof v === "function") continue;
    const value = k === "style" && typeof v === "object" ? styleText(v as Record<string, unknown>) : String(v);
    if (value === "" && k === "style") continue;
    attrs += ` ${attrName(k)}="${escape(value)}"`;
  }
  return `<${node.type}${attrs}>${svgString(props.children, handles)}</${node.type}>`;
}
