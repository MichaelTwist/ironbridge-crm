import { redirect } from 'next/navigation';
import { homePath } from '@/lib/auth/session';

export default async function Root() {
  redirect(await homePath());
}
