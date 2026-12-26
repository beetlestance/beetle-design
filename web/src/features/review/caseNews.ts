/* What is said to a screen reader each time another case opens. */
import { useEffect, useRef, useState } from 'react';

/** What the case announcement says when another case opens: its place and title. */
export function caseNews(position: number, total: number, title: string): string {
  return `State ${position} of ${total}: ${title}`;
}

/** A polite announcement each time another case opens (not for the one the page opened on), so a
    screen reader hears where Next, Previous, a key or a decision went. */
export function useCaseNews(current: string, sentence: string): string {
  const [news, setNews] = useState('');
  const shown = useRef(current);
  useEffect(() => {
    if (shown.current === current) return;
    shown.current = current;
    setNews(sentence);
  }, [current, sentence]);
  return news;
}
