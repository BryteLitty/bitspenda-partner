import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Building2, User, UserCheck } from 'lucide-react';
import { ProfileTab } from './tabs/ProfileTab';
import { ContactPersonTab } from './tabs/ContactPersonTab';
import { BusinessTab } from './tabs/BusinessTab';

type AccountTab = 'profile' | 'contact' | 'business';

export function AccountPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as AccountTab) || 'profile';
  const [activeTab, setActiveTab] = useState<AccountTab>(initialTab);

  const handleTabChange = (value: string) => {
    setActiveTab(value as AccountTab);
    setSearchParams({ tab: value });
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Account</h1>
        <p className="text-sm text-muted-foreground">
          Manage your profile, identity verification, and business compliance
        </p>
      </div>

      <Tabs value={activeTab} onValueChange={handleTabChange}>
        <TabsList className="grid w-full grid-cols-3 lg:w-auto lg:inline-grid">
          <TabsTrigger value="profile" className="gap-2">
            <User className="h-4 w-4 hidden sm:block" />
            Profile
          </TabsTrigger>
          <TabsTrigger value="contact" className="gap-2">
            <UserCheck className="h-4 w-4 hidden sm:block" />
            Contact Person
          </TabsTrigger>
          <TabsTrigger value="business" className="gap-2">
            <Building2 className="h-4 w-4 hidden sm:block" />
            Business
          </TabsTrigger>
        </TabsList>

        <TabsContent value="profile">
          <ProfileTab />
        </TabsContent>

        <TabsContent value="contact">
          <ContactPersonTab />
        </TabsContent>

        <TabsContent value="business">
          <BusinessTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
