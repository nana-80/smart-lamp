import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { Room } from '../types';
import api from '../services/api';

interface RoomsContextType {
  rooms: Room[];
  loading: boolean;
  error: string | null;
  refreshRooms: () => Promise<void>;
}

const RoomsContext = createContext<RoomsContextType | undefined>(undefined);

export const RoomsProvider = ({ children }: { children: ReactNode }) => {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshRooms = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await api.getRooms();
      setRooms(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch rooms');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    api.getRooms()
      .then(data => { if (active) setRooms(data); })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : 'Failed to fetch rooms'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <RoomsContext.Provider
      value={{
        rooms,
        loading,
        error,
        refreshRooms,
      }}
    >
      {children}
    </RoomsContext.Provider>
  );
};

export const useRooms = () => {
  const context = useContext(RoomsContext);
  if (!context) {
    throw new Error('useRooms must be used within RoomsProvider');
  }
  return context;
};
