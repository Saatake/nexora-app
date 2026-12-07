import { useEffect, type RefObject } from 'react';

/**
 * Revela elementos com `data-reveal` quando entram na tela.
 * Um único IntersectionObserver para a página toda; a animação é só
 * opacity + transform em CSS (composição na GPU, sem custo de layout).
 */
export const useReveal = (root: RefObject<HTMLElement | null>) => {
  useEffect(() => {
    const container = root.current;
    if (!container) return;
    const items = Array.from(container.querySelectorAll<HTMLElement>('[data-reveal]'));

    if (!('IntersectionObserver' in window)) {
      items.forEach((el) => el.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.12 }
    );

    items.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [root]);
};
