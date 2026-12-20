import React from 'react';
import AIStyleStudio from '../components/AIStyleStudio';

export default function AIStudioPage() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="bg-obsidian text-white rounded-2xl p-6">
        <span className="text-xs uppercase tracking-[0.2em] text-brass font-semibold">
          AI Style Studio
        </span>
        <h1 className="font-display text-2xl sm:text-3xl font-bold mt-1">
          Face-Shape Recommendations &amp; Virtual Try-On
        </h1>
        <p className="text-sm text-gray-300 mt-1">
          Get instant face-shape hairstyle recommendations. Sign in to try hairstyles directly on
          your head and save them to your profile.
        </p>
      </div>
      <AIStyleStudio />
    </div>
  );
}
