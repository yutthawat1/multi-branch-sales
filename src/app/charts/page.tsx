import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import Navbar from '@/components/Navbar';
import ChartsDashboard from '@/components/ChartsDashboard';

export const instant = false;
export default async function ChartsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, full_name, role, position, branch_code')
    .eq('id', user.id)
    .single();

  if (!profile) redirect('/login');

  const maxDays = profile.role === 'admin' || profile.role === 'fc' ? 30 : 7;

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar profile={profile} />
      <main className="max-w-7xl mx-auto p-4 sm:p-6">
        <ChartsDashboard maxDays={maxDays} />
      </main>
    </div>
  );
}
