import { useCallback, useState } from 'react';

const STORAGE_KEY = 'agora-sidebar-collapsed';

export const useSidebarCollapsed = () => {
  const [collapsed, setCollapsed] = useState<boolean>(
    () => localStorage.getItem(STORAGE_KEY) === 'true'
  );

  const toggle = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem(STORAGE_KEY, String(next));
      return next;
    });
  }, []);

  return [collapsed, toggle] as const;
};
