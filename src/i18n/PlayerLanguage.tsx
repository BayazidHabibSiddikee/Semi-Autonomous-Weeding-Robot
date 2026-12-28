import React, { createContext, useContext, useEffect, useState } from 'react';
import { playerText, type PlayerLanguage, type PlayerTextKey } from './playerText';

const key='agrifarma_player_language_v1';
const Context=createContext<{language:PlayerLanguage;setLanguage:(language:PlayerLanguage)=>void}>({language:'en',setLanguage:()=>{}});
function loadLanguage():PlayerLanguage {
  try { return localStorage.getItem(key)==='bn' ? 'bn' : 'en'; } catch { return 'en'; }
}
export function PlayerLanguageProvider({children}:{children:React.ReactNode}) {
  const [language,setLanguage]=useState<PlayerLanguage>(loadLanguage);
  useEffect(()=>{
    document.documentElement.lang=language;
    try {localStorage.setItem(key,language);} catch { /* Keep the selection for this session. */ }
  },[language]);
  return <Context.Provider value={{language,setLanguage}}>{children}</Context.Provider>;
}
export function usePlayerLanguage() {
  const {language,setLanguage}=useContext(Context);
  return {language,setLanguage,t:(key:PlayerTextKey)=>playerText(language,key)};
}
export function PlayerLanguageSelect() {
  const {language,setLanguage,t}=usePlayerLanguage();
  return <select aria-label={t('language')} value={language} onChange={e=>setLanguage(e.target.value==='bn' ? 'bn' : 'en')}
    className="rounded border border-emerald-900/20 bg-white px-1 py-1 text-xs font-semibold text-emerald-950">
    <option value="en">English</option><option value="bn">বাংলা</option>
  </select>;
}
