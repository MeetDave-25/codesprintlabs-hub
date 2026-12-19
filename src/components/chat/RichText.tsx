import { Fragment } from "react";

const URL_RE = /(https?:\/\/[^\s]+)/g;

/** Plain text with clickable links. */
export function RichText({ text }: { text: string }) {
  return (
    <>
      {text.split(URL_RE).map((part, i) =>
        i % 2 === 1 ? (
          <a key={i} href={part} target="_blank" rel="noreferrer noopener" className="break-all underline decoration-lime decoration-2 underline-offset-2 hover:bg-lime">
            {part}
          </a>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}
