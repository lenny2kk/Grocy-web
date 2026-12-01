import { render, screen, act, fireEvent } from '@testing-library/react';
import { SettingsContainer } from '../SettingsContainer';
import { useAuth } from '../../../contexts/AuthContext';
import { vi, describe, it, expect, beforeEach } from 'vitest';

vi.mock('../../../contexts/AuthContext', () => ({
  useAuth: vi.fn(),
}));

describe('SettingsContainer', () => {
  let mocks: any;
  const mockUserProfile = {
    uid: 'user123',
    email: 'test@example.com',
    displayName: 'Test User',
    currentFamilyId: 'family123',
    createdAt: new Date(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks = (globalThis as any).firebaseMocks;

    // Default useAuth mock
    vi.mocked(useAuth).mockReturnValue({
      user: { uid: 'user123' } as any,
      userProfile: mockUserProfile,
      loading: false,
      profileError: null,
      signIn: vi.fn(),
      signUp: vi.fn(),
      signOutUser: vi.fn(),
    });

    // Mock clipboard writeText
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
    });
  });

  it('creates an invite code for the current family and allows copying it', async () => {
    mocks.setDoc.mockResolvedValueOnce(undefined);

    render(<SettingsContainer />);

    // Trigger snapshot for family members list
    await act(async () => {
      (globalThis as any).triggerSnapshot([]);
    });

    expect(screen.getByText('Ustawienia')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByText('Utwórz kod zaproszenia'));
    });

    expect(mocks.setDoc).toHaveBeenCalledTimes(1);
    const [ref, data] = mocks.setDoc.mock.calls[0];
    expect(ref.path).toMatch(/^invites\/[A-HJ-NP-Z2-9]{6}$/);
    expect(data).toEqual(
      expect.objectContaining({ familyId: 'family123', createdBy: 'user123', expiresAt: expect.any(Date) })
    );

    const code = ref.path.split('/')[1];
    expect(screen.getByText(code)).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByTitle('Kopiuj kod zaproszenia'));
    });
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(code);
  });

  it('joins a family with a valid invite code', async () => {
    mocks.getDoc.mockResolvedValueOnce({
      exists: () => true,
      data: () => ({ familyId: 'host-family-456', expiresAt: { toDate: () => new Date(Date.now() + 3600_000) } }),
    });
    mocks.updateDoc.mockResolvedValueOnce(undefined);

    render(<SettingsContainer />);

    // Load family members list
    await act(async () => {
      (globalThis as any).triggerSnapshot([]);
    });

    const joinInput = screen.getByPlaceholderText('np. K7M2QX');
    fireEvent.change(joinInput, { target: { value: 'abc234' } });

    await act(async () => {
      fireEvent.click(screen.getByText('Dołącz'));
    });

    expect(mocks.getDoc).toHaveBeenCalledWith(expect.objectContaining({ path: 'invites/ABC234' }));
    expect(mocks.updateDoc).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'users/user123' }),
      { currentFamilyId: 'host-family-456', joinedWithInvite: 'ABC234' }
    );
    expect(screen.getByText(/Dołączono do rodziny/)).toBeInTheDocument();
  });

  it('rejects an expired invite code without changing the profile', async () => {
    mocks.getDoc.mockResolvedValueOnce({
      exists: () => true,
      data: () => ({ familyId: 'host-family-456', expiresAt: { toDate: () => new Date(Date.now() - 1000) } }),
    });

    render(<SettingsContainer />);

    await act(async () => {
      (globalThis as any).triggerSnapshot([]);
    });

    fireEvent.change(screen.getByPlaceholderText('np. K7M2QX'), { target: { value: 'OLD234' } });
    await act(async () => {
      fireEvent.click(screen.getByText('Dołącz'));
    });

    expect(screen.getByText(/Ten kod już wygasł/)).toBeInTheDocument();
    expect(mocks.updateDoc).not.toHaveBeenCalled();
  });

  it('allows leaving a family group successfully', async () => {
    mocks.updateDoc.mockResolvedValueOnce(undefined);

    render(<SettingsContainer />);

    // Load family members list
    await act(async () => {
      (globalThis as any).triggerSnapshot([]);
    });

    const leaveBtn = screen.getByText('Opuść rodzinę i wróć do bazy prywatnej');

    await act(async () => {
      fireEvent.click(leaveBtn);
    });

    // Verify updateDoc reverts currentFamilyId back to user's uid
    expect(mocks.updateDoc).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'users/user123' }),
      { currentFamilyId: 'user123' }
    );
  });

  it('renders family members list in real-time', async () => {
    // Override useAuth to set currentFamilyId matching user's UID (user123)
    vi.mocked(useAuth).mockReturnValue({
      user: { uid: 'user123' } as any,
      userProfile: {
        ...mockUserProfile,
        currentFamilyId: 'user123',
      },
      loading: false,
      profileError: null,
      signIn: vi.fn(),
      signUp: vi.fn(),
      signOutUser: vi.fn(),
    });

    render(<SettingsContainer />);

    // Simulate onSnapshot update with two members: host (user123) and another member
    await act(async () => {
      (globalThis as any).triggerSnapshot([
        {
          id: 'user123',
          data: () => ({
            displayName: 'Gospodarz User',
            email: 'host@example.com',
            currentFamilyId: 'user123',
          }),
        },
        {
          id: 'another-user',
          data: () => ({
            displayName: 'Pomocnik User',
            email: 'helper@example.com',
            currentFamilyId: 'user123',
          }),
        },
      ]);
    });

    expect(screen.getByText('Członkowie rodziny')).toBeInTheDocument();
    expect(screen.getByText('2 osoby')).toBeInTheDocument();
    expect(screen.getByText((_content, element) => element?.textContent === 'Gospodarz User (Ty)')).toBeInTheDocument();
    expect(screen.getByText('Pomocnik User')).toBeInTheDocument();
    expect(screen.getByText('Gospodarz')).toBeInTheDocument();
    expect(screen.getByText('Członek')).toBeInTheDocument();
  });
});
