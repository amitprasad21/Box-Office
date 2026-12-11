import { useEffect } from 'react';

export const PRODUCT_NAME = 'Box Office'; // DEC-068

/** Sets "{title} · Box Office" so pages are distinguishable in history and to screen readers. */
export function useDocumentTitle(title: string): void {
  useEffect(() => {
    document.title = `${title} · ${PRODUCT_NAME}`;
  }, [title]);
}
