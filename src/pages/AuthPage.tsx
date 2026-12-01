import { useState } from 'react';
import { AuthLayout } from '../components/auth/AuthLayout';
import { LoginForm } from '../components/auth/LoginForm';
import { RegisterForm } from '../components/auth/RegisterForm';

export const AuthPage = () => {
  const [isRegister, setIsRegister] = useState(false);

  return (
    <>
      {isRegister ? (
        <AuthLayout 
          title="Załóż konto" 
          subtitle="Konto przyda się, żeby dzielić spiżarnię z rodziną."
        >
          <RegisterForm onSwitchToLogin={() => setIsRegister(false)} />
        </AuthLayout>
      ) : (
        <AuthLayout 
          title="Zaloguj się" 
          subtitle="Twoja spiżarnia i lista zakupów czekają."
        >
          <LoginForm onSwitchToRegister={() => setIsRegister(true)} />
        </AuthLayout>
      )}
    </>
  );
};

export default AuthPage;
