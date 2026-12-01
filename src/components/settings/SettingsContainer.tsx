/* eslint-disable react-hooks/set-state-in-effect */
import React, { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { doc, updateDoc, collection, query, where, onSnapshot } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { Copy, Check, LogOut, Share2, Loader2 } from 'lucide-react';
import { PageHeader } from '../ui/PageHeader';
import { Notice } from '../ui/Notice';

const pluralPeople = (n: number) => {
  if (n === 1) return 'osoba';
  const lastTwo = n % 100;
  const last = n % 10;
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return 'osoby';
  return 'osób';
};

interface FamilyMember {
  uid: string;
  displayName: string;
  email: string;
  currentFamilyId: string;
}

export const SettingsContainer: React.FC = () => {
  const { user, userProfile, profileError, signOutUser } = useAuth();
  const [copiedType, setCopiedType] = useState<'userId' | 'familyId' | null>(null);
  const [familyInputId, setFamilyInputId] = useState('');
  
  // Local operation states
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  
  // Members list states
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [membersError, setMembersError] = useState<string | null>(null);

  // Query family members real-time from Firestore /users
  useEffect(() => {
    if (!user || !userProfile?.currentFamilyId) {
      setMembers([]);
      return;
    }

    setLoadingMembers(true);
    setMembersError(null);

    const q = query(
      collection(db, 'users'),
      where('currentFamilyId', '==', userProfile.currentFamilyId)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list: FamilyMember[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        list.push({
          uid: docSnap.id,
          displayName: data.displayName || '',
          email: data.email || '',
          currentFamilyId: data.currentFamilyId || ''
        });
      });
      setMembers(list);
      setLoadingMembers(false);
    }, (err) => {
      console.error('Error fetching family members:', err);
      setMembersError(`Błąd pobierania członków rodziny z Firestore: ${err.message}. Sprawdź reguły zabezpieczeń.`);
      setLoadingMembers(false);
    });

    return () => unsubscribe();
  }, [user, userProfile?.currentFamilyId]);

  // Handle loading and errors for the userProfile state
  if (!user) return null;

  if (profileError) {
    return (
      <div className="space-y-8">
        <PageHeader title="Ustawienia" />
        <div className="panel max-w-xl space-y-4 p-6">
          <h2 className="section-title">Nie udało się wczytać Twojego profilu</h2>
          <p className="text-sm leading-relaxed text-ink-soft">
            Baza danych nie pozwoliła odczytać Twojego konta. Sprawdź, czy w konsoli Firebase włączona jest baza Firestore
            i czy reguły bezpieczeństwa pozwalają na odczyt i zapis.
          </p>
          <p className="break-all rounded-lg bg-tomato-tint p-3 font-mono text-xs text-tomato">{profileError}</p>
          <button onClick={() => signOutUser()} className="btn-secondary">
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Wyloguj się
          </button>
        </div>
      </div>
    );
  }

  if (!userProfile) {
    return (
      <div className="space-y-8">
        <PageHeader title="Ustawienia" />
        <div className="flex items-center justify-center py-16 text-sm text-ink-soft">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-basil" aria-hidden="true" />
          Pobieranie profilu użytkownika...
        </div>
      </div>
    );
  }

  const handleCopy = (text: string, type: 'userId' | 'familyId') => {
    navigator.clipboard.writeText(text);
    setCopiedType(type);
    setTimeout(() => setCopiedType(null), 2000);
  };

  const handleJoinFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    const targetFamilyId = familyInputId.trim();

    if (!targetFamilyId) {
      setError('Wpisz ID rodziny.');
      return;
    }

    if (targetFamilyId === userProfile.currentFamilyId) {
      setError('Należysz już do tej rodziny.');
      return;
    }

    setIsLoading(true);
    try {
      const userRef = doc(db, 'users', user.uid);
      await updateDoc(userRef, {
        currentFamilyId: targetFamilyId
      });
      setSuccess(`Pomyślnie dołączono do rodziny o ID: ${targetFamilyId}`);
      setFamilyInputId('');
    } catch (err) {
      console.error('Error joining family:', err);
      const message = err instanceof Error ? err.message : 'Wystąpił błąd podczas dołączania do rodziny.';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLeaveFamily = async () => {
    setError(null);
    setSuccess(null);
    setIsLoading(true);
    try {
      const userRef = doc(db, 'users', user.uid);
      await updateDoc(userRef, {
        currentFamilyId: user.uid
      });
      setSuccess('Powrócono do prywatnego konta.');
    } catch (err) {
      console.error('Error leaving family:', err);
      setError('Wystąpił błąd podczas opuszczania rodziny.');
    } finally {
      setIsLoading(false);
    }
  };

  const isPrivateAccount = userProfile.currentFamilyId === user.uid;

  const initial = (userProfile.displayName || userProfile.email || '?').trim().charAt(0).toUpperCase();

  const renderCopyRow = ({ label, hint, value, type, title }: { label: string; hint: string; value: string; type: 'userId' | 'familyId'; title: string }) => (
    <div className="flex items-center gap-3 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-ink">{label}</p>
        <p className="text-[13px] text-ink-faint">{hint}</p>
        <p className="mt-1 truncate font-mono text-[13px] text-ink-soft">{value}</p>
      </div>
      <button onClick={() => handleCopy(value, type)} className="btn-secondary shrink-0 px-3 py-2" title={title}>
        {copiedType === type ? (
          <>
            <Check className="h-4 w-4 text-basil" aria-hidden="true" />
            <span>Skopiowano</span>
          </>
        ) : (
          <>
            <Copy className="h-4 w-4" aria-hidden="true" />
            <span>Kopiuj</span>
          </>
        )}
      </button>
    </div>
  );

  return (
    <div className="space-y-8">
      <PageHeader title="Ustawienia" lede="Twoje konto i wspólna spiżarnia z rodziną." />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2 lg:gap-8">
        <div className="space-y-6">
          {/* Profile */}
          <section className="panel p-5" aria-labelledby="profile-title">
            <h2 id="profile-title" className="sr-only">
              Profil
            </h2>
            <div className="flex items-center gap-4">
              <span
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-basil-tint font-display text-xl font-bold text-basil"
                aria-hidden="true"
              >
                {initial}
              </span>
              <div className="min-w-0">
                <p className="truncate text-base font-semibold">{userProfile.displayName}</p>
                <p className="truncate text-sm text-ink-soft">{userProfile.email}</p>
              </div>
            </div>
            <p className="mt-4 rounded-xl bg-paper px-4 py-3 text-sm text-ink-soft">
              {isPrivateAccount ? (
                <>
                  <strong className="font-semibold text-ink">Konto prywatne.</strong> Spiżarnia i przepisy są tylko Twoje.
                </>
              ) : (
                <>
                  <strong className="font-semibold text-ink">Konto współdzielone.</strong> Korzystasz ze spiżarni rodziny.
                </>
              )}
            </p>

            <div className="mt-2 divide-y divide-line">
              {renderCopyRow({
                label: "Mój numer ID użytkownika",
                hint: "Twój osobisty identyfikator.",
                value: userProfile.uid,
                type: "userId",
                title: "Kopiuj ID Użytkownika",
              })}
              {renderCopyRow({
                label: "ID rodziny",
                hint: "Wyślij go bliskim, żeby dołączyli do tej spiżarni.",
                value: userProfile.currentFamilyId,
                type: "familyId",
                title: "Kopiuj ID Rodziny",
              })}
            </div>
          </section>

          <button onClick={() => signOutUser()} className="btn-secondary hidden w-full py-3 lg:flex">
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Wyloguj się
          </button>
        </div>

        <div className="space-y-6">
          {/* Family group */}
          <section className="panel space-y-4 p-5" aria-labelledby="family-title">
            <div>
              <h2 id="family-title" className="section-title">
                Dołącz do rodziny
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-ink-soft">
                Poproś domownika o jego ID rodziny i wklej je poniżej. Od tej chwili będziecie widzieć tę samą spiżarnię,
                przepisy i listę rodzinną.
              </p>
            </div>

            {error && <Notice tone="error" compact>{error}</Notice>}
            {success && <Notice tone="success" compact>{success}</Notice>}

            <form onSubmit={handleJoinFamily} className="flex gap-2">
              <label htmlFor="family-id" className="sr-only">
                ID rodziny
              </label>
              <input
                id="family-id"
                type="text"
                value={familyInputId}
                onChange={(e) => setFamilyInputId(e.target.value)}
                placeholder="Wklej ID innego użytkownika"
                disabled={isLoading}
                className="field min-w-0 flex-1 font-mono placeholder:font-sans"
                autoComplete="off"
                spellCheck={false}
                required
              />
              <button type="submit" disabled={isLoading} className="btn-primary shrink-0">
                {isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Share2 className="h-4 w-4" aria-hidden="true" />
                )}
                Dołącz
              </button>
            </form>

            {!isPrivateAccount && (
              <div className="space-y-3 border-t border-line pt-4">
                <p className="text-sm text-ink-soft">
                  Możesz w każdej chwili wrócić do własnej, prywatnej spiżarni. Dane rodziny zostaną u pozostałych.
                </p>
                <button type="button" onClick={handleLeaveFamily} disabled={isLoading} className="btn-danger w-full">
                  {isLoading ? 'Opuszczanie...' : 'Opuść rodzinę i wróć do bazy prywatnej'}
                </button>
              </div>
            )}
          </section>

          {/* Family members */}
          <section className="panel p-5" aria-labelledby="members-title">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="members-title" className="section-title">
                Członkowie rodziny
              </h2>
              <span className="text-sm text-ink-faint">
                {members.length} {pluralPeople(members.length)}
              </span>
            </div>

            {membersError ? (
              <div className="mt-4">
                <Notice tone="error" compact>{membersError}</Notice>
              </div>
            ) : loadingMembers ? (
              <div className="flex items-center justify-center py-6 text-sm text-ink-soft">
                <Loader2 className="mr-2 h-4 w-4 animate-spin text-basil" aria-hidden="true" />
                Wczytywanie członków rodziny...
              </div>
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {members.map((m) => {
                  const isMe = m.uid === user.uid;
                  const isHost = m.uid === userProfile.currentFamilyId;
                  return (
                    <li key={m.uid} className="flex items-center gap-3 py-3">
                      <span
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-paper font-display text-sm font-bold text-ink-soft"
                        aria-hidden="true"
                      >
                        {(m.displayName || m.email || '?').charAt(0).toUpperCase()}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink">
                          {m.displayName} {isMe && <span className="font-normal text-ink-faint">(Ty)</span>}
                        </p>
                        <p className="truncate text-[13px] text-ink-faint">{m.email}</p>
                      </div>
                      {isHost ? (
                        <span className="shrink-0 rounded-full bg-basil-tint px-2.5 py-0.5 text-xs font-semibold text-basil-dark">
                          Gospodarz
                        </span>
                      ) : (
                        <span className="shrink-0 rounded-full bg-paper px-2.5 py-0.5 text-xs font-semibold text-ink-soft">
                          Członek
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <button onClick={() => signOutUser()} className="btn-secondary w-full py-3 lg:hidden">
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Wyloguj się
          </button>
        </div>
      </div>
    </div>
  );
};
