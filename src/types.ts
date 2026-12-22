export type Lang = 'en' | 'ar';
export type Tab = 'home' | 'training' | 'library' | 'nutrition' | 'ai' | 'more';
export type Profile = { id: string; display_name: string; phone?: string | null; preferred_language?: Lang; role: 'client' | 'coach' | 'admin'; gender?: 'male' | 'female' };
export type Plan = { id?: string; title: string; summary?: string; plan?: any[]; daily_calories?: number | null; daily_protein_g?: number | null; water_liters?: number | null; created_at?: string };
export type ChatItem = { role: 'user' | 'model'; text: string };
