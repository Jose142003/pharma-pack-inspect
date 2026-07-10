import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { getPreference, savePreference } from '../database';
import { Industry, getIndustry, DEFAULT_INDUSTRY } from '../constants/industries';

interface IndustryContextType {
  industry: Industry;
  industryId: string;
  setIndustryId: (id: string) => Promise<void>;
}

const IndustryContext = createContext<IndustryContextType>({
  industry: getIndustry(DEFAULT_INDUSTRY),
  industryId: DEFAULT_INDUSTRY,
  setIndustryId: async () => {},
});

export function IndustryProvider({ children }: { children: ReactNode }) {
  const [industryId, setIndustryIdState] = useState(DEFAULT_INDUSTRY);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const stored = await getPreference('industry');
        if (stored) setIndustryIdState(stored);
      } catch {}
      setLoaded(true);
    })();
  }, []);

  const setIndustryId = async (id: string) => {
    setIndustryIdState(id);
    await savePreference('industry', id);
  };

  return (
    <IndustryContext.Provider
      value={{
        industry: getIndustry(industryId),
        industryId,
        setIndustryId,
      }}
    >
      {children}
    </IndustryContext.Provider>
  );
}

export const useIndustry = () => useContext(IndustryContext);
