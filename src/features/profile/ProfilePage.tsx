import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { useAuthStore } from '@/stores/authStore';
import * as authApi from '@/api/auth';
import * as tenantApi from '@/api/tenant';
import { getErrorMessage } from '@/api/client';
import { Check, AlertCircle, Building2, User, Lock } from 'lucide-react';

export function ProfilePage() {
  const { admin } = useAuthStore();

  const [loading, setLoading] = useState(true);
  const [tenantName, setTenantName] = useState('');
  const [tenantAddress, setTenantAddress] = useState('');
  const [tenantPhone, setTenantPhone] = useState('');
  const [tenantEmail, setTenantEmail] = useState('');
  const [tenantCountry, setTenantCountry] = useState('');
  const [contactName, setContactName] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');

  const [editingProfile, setEditingProfile] = useState(false);

  const loadProfile = async () => {
    setLoading(true);
    try {
      const profile = await tenantApi.getProfile();
      setTenantName(profile.name || '');
      setTenantAddress(profile.address || '');
      setTenantPhone(profile.phone || '');
      setTenantEmail(profile.email || '');
      setTenantCountry(profile.country || '');
      setContactName(profile.contact_name || '');
    } catch (err) {
      setProfileError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadProfile();
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError('');
    setProfileSuccess('');

    setSavingProfile(true);
    try {
      await tenantApi.updateProfile({
        address: tenantAddress || undefined,
        phone: tenantPhone || undefined,
        email: tenantEmail || undefined,
        country: tenantCountry || undefined,
        contact_name: contactName || undefined,
      });
      setProfileSuccess('Profile updated');
      setEditingProfile(false);
      setTimeout(() => setProfileSuccess(''), 3000);
    } catch (err) {
      setProfileError(getErrorMessage(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError('');
    setPasswordSuccess('');

    if (newPassword !== confirmPassword) {
      setPasswordError('Passwords do not match');
      return;
    }

    if (newPassword.length < 8) {
      setPasswordError('Password must be at least 8 characters');
      return;
    }

    setChangingPassword(true);
    try {
      await authApi.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      setPasswordSuccess('Password changed');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => setPasswordSuccess(''), 3000);
    } catch (err) {
      setPasswordError(getErrorMessage(err));
    } finally {
      setChangingPassword(false);
    }
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(word => word[0])
      .join('')
      .toUpperCase()
      .slice(0, 2) || 'BP';
  };

  const fullName = admin?.first_name || admin?.last_name
    ? `${admin.first_name || ''} ${admin.last_name || ''}`.trim()
    : null;

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Profile</h1>
        <p className="text-sm text-muted-foreground">Manage your account settings</p>
      </div>

      {profileSuccess && (
        <div className="flex items-center gap-2 rounded-lg bg-positive-subtle border border-positive/25 p-3 text-sm text-positive-subtle-foreground">
          <Check className="h-4 w-4" />
          {profileSuccess}
        </div>
      )}

      <div className="space-y-6">
        {/* Profile Header Card */}
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <div className="h-16 w-16 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-xl font-bold shrink-0">
                {getInitials(tenantName)}
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-xl font-semibold truncate">{tenantName || 'Your Company'}</h2>
                <p className="text-sm text-muted-foreground">{admin?.email}</p>
                {fullName && (
                  <p className="text-sm text-muted-foreground">{fullName}</p>
                )}
              </div>
              <span className={`shrink-0 inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                admin?.is_active ? 'bg-positive-subtle text-positive-subtle-foreground' : 'bg-negative-subtle text-negative-subtle-foreground'
              }`}>
                {admin?.is_active ? 'Active' : 'Inactive'}
              </span>
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Business Info Card - Read Only */}
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-2 mb-4">
                <Building2 className="h-5 w-5 text-muted-foreground" />
                <h2 className="font-semibold">Business Information</h2>
              </div>
              <div className="space-y-4">
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wide">Business Name</p>
                  <p className="font-medium mt-1">{tenantName || '-'}</p>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wide">Country</p>
                    <p className="font-medium mt-1">{tenantCountry || '-'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wide">Address</p>
                    <p className="font-medium mt-1">{tenantAddress || '-'}</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Contact Person Card - Editable */}
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <User className="h-5 w-5 text-muted-foreground" />
                  <h2 className="font-semibold">Contact Person</h2>
                </div>
                {!editingProfile && (
                  <Button variant="outline" size="sm" onClick={() => setEditingProfile(true)}>
                    Edit
                  </Button>
                )}
              </div>

              {editingProfile ? (
                <form onSubmit={handleSaveProfile} className="space-y-4">
                  {profileError && (
                    <div className="flex items-center gap-2 rounded-lg border border-negative/25 bg-negative-subtle p-3 text-sm text-negative-subtle-foreground">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      {profileError}
                    </div>
                  )}

                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="contactName">Full Name</Label>
                      <Input
                        id="contactName"
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        placeholder="John Doe"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="tenantEmail">Email</Label>
                      <Input
                        id="tenantEmail"
                        type="email"
                        value={tenantEmail}
                        onChange={(e) => setTenantEmail(e.target.value)}
                        placeholder="contact@company.com"
                      />
                      <p className="text-xs text-muted-foreground">Used for notifications</p>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="tenantPhone">Phone</Label>
                      <Input
                        id="tenantPhone"
                        type="tel"
                        value={tenantPhone}
                        onChange={(e) => setTenantPhone(e.target.value)}
                        placeholder="+1 234 567 8900"
                      />
                    </div>
                  </div>

                  <div className="flex gap-2 pt-2">
                    <Button type="submit" disabled={savingProfile} size="sm">
                      {savingProfile ? <LoadingSpinner size="sm" /> : 'Save Changes'}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEditingProfile(false);
                        setProfileError('');
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                </form>
              ) : (
                <div className="space-y-4">
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wide">Full Name</p>
                    <p className="font-medium mt-1">{contactName || '-'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wide">Email</p>
                    <p className="font-medium mt-1">{tenantEmail || '-'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wide">Phone</p>
                    <p className="font-medium mt-1">{tenantPhone || '-'}</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Change Password Card */}
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-2 mb-6">
              <Lock className="h-5 w-5 text-muted-foreground" />
              <h2 className="font-semibold">Change Password</h2>
            </div>

            <form onSubmit={handleChangePassword}>
              {passwordError && (
                <div className="flex items-center gap-2 rounded-lg border border-negative/25 bg-negative-subtle p-3 text-sm text-negative-subtle-foreground mb-4">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  {passwordError}
                </div>
              )}
              {passwordSuccess && (
                <div className="flex items-center gap-2 rounded-lg bg-positive-subtle border border-positive/25 p-3 text-sm text-positive-subtle-foreground mb-4">
                  <Check className="h-4 w-4" />
                  {passwordSuccess}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-3 mb-4">
                <div className="space-y-2">
                  <Label htmlFor="currentPassword">Current Password</Label>
                  <Input
                    id="currentPassword"
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="••••••••"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="newPassword">New Password</Label>
                  <Input
                    id="newPassword"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirmPassword">Confirm Password</Label>
                  <Input
                    id="confirmPassword"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                  />
                </div>
              </div>

              <Button
                type="submit"
                size="sm"
                disabled={changingPassword || !currentPassword || !newPassword || !confirmPassword}
              >
                {changingPassword ? <LoadingSpinner size="sm" /> : 'Update Password'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
