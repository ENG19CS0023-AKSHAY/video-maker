/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React from 'react';

interface SavingProgressPageProps {
  message?: string;
}

/**
 * A fullscreen overlay that displays a loading animation and text indicating that
 * a video remix is being created.
 */
export const SavingProgressPage: React.FC<SavingProgressPageProps> = ({ message = 'Creating your video...' }) => {
  return (
    <div
      className="fixed inset-0 bg-gray-950 flex flex-col items-center justify-center z-50 animate-fade-in"
      aria-live="polite"
      aria-busy="true">
      <div className="relative">
        <div className="w-20 h-20 border-4 border-purple-500/20 rounded-full"></div>
        <div className="w-20 h-20 border-t-4 border-purple-500 rounded-full animate-spin absolute top-0 left-0"></div>
      </div>
      <h2 className="text-2xl font-bold text-white mt-8 tracking-tight">
        {message}
      </h2>
      <p className="text-gray-500 mt-2 font-medium">
        Video Maker is bringing your vision to life.
      </p>
    </div>
  );
};
