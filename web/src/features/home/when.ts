/** Home's dates: "12 December, 23:27" in the reader's locale. */
export const when = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
});
