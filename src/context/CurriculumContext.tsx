import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { SectionId, SectionMeta, Topic } from '../types/math';
import { useAuth } from './AuthContext';

interface CurriculumContextValue {
  sections: SectionMeta[];
  topics: Topic[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  getTopicById: (id: string) => Topic | undefined;
  getTopicsBySection: (sectionId: SectionId) => Topic[];
  searchTopics: (query: string) => Topic[];
}

const CurriculumContext = createContext<CurriculumContextValue | null>(null);

export const CurriculumProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { status, hasAccess, refreshSession } = useAuth();
  const [sections, setSections] = useState<SectionMeta[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCurriculum = useCallback(async () => {
    if (status !== 'authenticated' || !hasAccess) {
      setSections([]);
      setTopics([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/content/curriculum', {
        method: 'GET',
        credentials: 'include',
        headers: { Accept: 'application/json' },
      });

      if (res.status === 401 || res.status === 403) {
        setSections([]);
        setTopics([]);
        await refreshSession();
        return;
      }

      if (!res.ok) {
        setError('Не удалось загрузить учебные материалы.');
        return;
      }

      const data = (await res.json()) as { sections: SectionMeta[]; topics: Topic[] };
      setSections(data.sections ?? []);
      setTopics(data.topics ?? []);
    } catch {
      setError('Ошибка соединения при загрузке материалов.');
    } finally {
      setLoading(false);
    }
  }, [status, hasAccess, refreshSession]);

  useEffect(() => {
    void loadCurriculum();
  }, [loadCurriculum]);

  const getTopicById = useCallback(
    (id: string) => topics.find((t) => t.id === id),
    [topics]
  );

  const getTopicsBySection = useCallback(
    (sectionId: SectionId) =>
      topics.filter((t) => t.sectionId === sectionId).sort((a, b) => a.order - b.order),
    [topics]
  );

  const searchTopics = useCallback(
    (query: string) => {
      const q = query.trim().toLowerCase();
      if (!q) return [];
      return topics.filter((t) => {
        if (t.title.toLowerCase().includes(q) || t.subtitle.toLowerCase().includes(q)) return true;
        if (t.formulas.some((f) => f.title.toLowerCase().includes(q) || f.latex.toLowerCase().includes(q))) {
          return true;
        }
        if (t.theory.some((p) => p.toLowerCase().includes(q))) return true;
        return false;
      });
    },
    [topics]
  );

  return (
    <CurriculumContext.Provider
      value={{
        sections,
        topics,
        loading,
        error,
        reload: loadCurriculum,
        getTopicById,
        getTopicsBySection,
        searchTopics,
      }}
    >
      {children}
    </CurriculumContext.Provider>
  );
};

export function useCurriculum(): CurriculumContextValue {
  const ctx = useContext(CurriculumContext);
  if (!ctx) throw new Error('useCurriculum must be used inside CurriculumProvider');
  return ctx;
}
