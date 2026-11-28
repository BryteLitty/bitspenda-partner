import { useSearchParams } from 'react-router-dom';
import { Building2, User, UserCheck } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { PageHeader } from '@/components/shared/PageHeader';
import { ProfileTab } from './tabs/ProfileTab';
import { ContactPersonTab } from './tabs/ContactPersonTab';
import { BusinessTab } from './tabs/BusinessTab';

type AccountTab = 'profile' | 'contact' | 'business';
const TABS: AccountTab[] = ['profile', 'contact', 'business'];

export function AccountPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get('tab') as AccountTab | null;
  const activeTab: AccountTab = requested && TABS.includes(requested) ? requested : 'profile';

  return (
    <div className="space-y-6">
      <PageHeader title="Account" description="Manage your profile, identity verification and business compliance." />

      <Tabs value={activeTab} onValueChange={(value) => setSearchParams({ tab: value }, { replace: true })}>
        <div className="border-b">
          <TabsList>
            <TabsTrigger value="profile">
              <User aria-hidden="true" className="hidden h-4 w-4 sm:block" />
              Profile
            </TabsTrigger>
            <TabsTrigger value="contact">
              <UserCheck aria-hidden="true" className="hidden h-4 w-4 sm:block" />
              Contact person
            </TabsTrigger>
            <TabsTrigger value="business">
              <Building2 aria-hidden="true" className="hidden h-4 w-4 sm:block" />
              Business
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="profile" className="mt-6">
          <ProfileTab />
        </TabsContent>
        <TabsContent value="contact" className="mt-6">
          <ContactPersonTab />
        </TabsContent>
        <TabsContent value="business" className="mt-6">
          <BusinessTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
