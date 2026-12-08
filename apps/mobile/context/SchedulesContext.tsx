import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { Schedule } from '../types';
import api from '../services/api';

interface SchedulesContextType {
  schedules: Schedule[];
  loading: boolean;
  error: string | null;
  refreshSchedules: () => Promise<void>;
}

const SchedulesContext = createContext<SchedulesContextType | undefined>(undefined);

export const SchedulesProvider = ({ children }: { children: ReactNode }) => {
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshSchedules = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await api.getSchedules();
      setSchedules(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch schedules');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    api.getSchedules()
      .then(data => { if (active) setSchedules(data); })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : 'Failed to fetch schedules'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <SchedulesContext.Provider
      value={{
        schedules,
        loading,
        error,
        refreshSchedules,
      }}
    >
      {children}
    </SchedulesContext.Provider>
  );
};

export const useSchedules = () => {
  const context = useContext(SchedulesContext);
  if (!context) {
    throw new Error('useSchedules must be used within SchedulesProvider');
  }
  return context;
};
