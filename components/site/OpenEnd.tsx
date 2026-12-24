/** A heading whose last word is set wide and light. Rendered on the server in its final shape: nothing restyles it later. */
export function OpenEnd({ text }: { text: string }) {
  const at = text.trimEnd().lastIndexOf(" ") + 1;
  return (
    <>
      {text.slice(0, at)}
      <span className="t-open">{text.slice(at)}</span>
    </>
  );
}
