import React from 'react';
import { useLms } from '../context/LmsContext';

export const NotFoundPage: React.FC<{ title?: string; message?: string }> = ({
  title = 'Page not found',
  message = 'The page you requested does not exist or has been moved.',
}) => {
  const { navigate, isAuthenticated, currentUser } = useLms();
  const home = isAuthenticated ? `/dashboard/${currentUser.role.toLowerCase()}` : '/login';
  return (
    <div className="min-h-screen bg-[#0A0B0E] text-[#F3F4F6] flex items-center justify-center px-4">
      <div className="max-w-md w-full bg-[#13161F] border border-[#232734] rounded-lg p-8 text-center space-y-4">
        <p className="font-mono text-5xl font-bold text-brand-champagne">404</p>
        <h1 className="text-xl font-semibold">{title}</h1>
        <p className="text-sm text-[#9CA3AF]">{message}</p>
        <button
          type="button"
          onClick={() => navigate(home)}
          className="w-full py-2.5 rounded-md bg-brand-champagne text-[#0A0B0E] text-sm font-semibold"
        >
          Go to {isAuthenticated ? 'Dashboard' : 'Sign In'}
        </button>
      </div>
    </div>
  );
};
