import React from 'react';
import Link from 'next/link';
import { prisma } from '../lib/prisma';
import CampaignForm from '../components/CampaignForm';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const usersCount = await prisma.user.count();
  const messagesCount = await prisma.message.count();
  const conversationsCount = await prisma.conversation.count();

  return (
    <main className="min-h-screen bg-[#0B0F19] flex items-center justify-center p-6 relative overflow-hidden font-sans">
      {/* Background Blobs for Glassmorphism Effect */}
      <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] bg-blue-600/20 blur-[120px] rounded-full pointer-events-none" />
      <div className="absolute bottom-[-20%] right-[-10%] w-[50%] h-[50%] bg-purple-600/20 blur-[120px] rounded-full pointer-events-none" />

      <div className="w-full max-w-6xl z-10 space-y-16">
        <header className="text-center space-y-4">
          <h1 className="text-5xl md:text-6xl font-extrabold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-indigo-400 to-purple-400 drop-shadow-sm pb-2">
            Dashboard Overview
          </h1>
          <p className="text-lg md:text-xl text-gray-400 font-medium">
            Real-time analytics for your WhatsApp Bot
          </p>
        </header>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 px-4">
          {/* Card 1: Users */}
          <div className="group relative bg-white/5 backdrop-blur-xl border border-white/10 p-8 rounded-3xl hover:bg-white/10 transition-all duration-500 ease-out hover:-translate-y-2 hover:shadow-[0_8px_30px_rgb(0,0,0,0.12)] hover:shadow-blue-500/20">
            <div className="absolute inset-0 bg-gradient-to-br from-blue-500/10 to-transparent opacity-0 group-hover:opacity-100 rounded-3xl transition-opacity duration-500" />
            <div className="relative flex flex-col items-center space-y-6">
              <div className="p-4 bg-blue-500/10 text-blue-400 rounded-2xl ring-1 ring-blue-500/20 group-hover:ring-blue-400 group-hover:scale-110 transition-all duration-500">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                </svg>
              </div>
              <div className="text-center">
                <p className="text-sm uppercase tracking-widest text-gray-400 font-semibold mb-2">Total Users</p>
                <h2 className="text-6xl font-black text-white tracking-tight">{usersCount}</h2>
              </div>
            </div>
          </div>

          {/* Card 2: Conversations */}
          <div className="group relative bg-white/5 backdrop-blur-xl border border-white/10 p-8 rounded-3xl hover:bg-white/10 transition-all duration-500 ease-out hover:-translate-y-2 hover:shadow-[0_8px_30px_rgb(0,0,0,0.12)] hover:shadow-purple-500/20">
            <div className="absolute inset-0 bg-gradient-to-br from-purple-500/10 to-transparent opacity-0 group-hover:opacity-100 rounded-3xl transition-opacity duration-500" />
            <div className="relative flex flex-col items-center space-y-6">
              <div className="p-4 bg-purple-500/10 text-purple-400 rounded-2xl ring-1 ring-purple-500/20 group-hover:ring-purple-400 group-hover:scale-110 transition-all duration-500">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
                </svg>
              </div>
              <div className="text-center">
                <p className="text-sm uppercase tracking-widest text-gray-400 font-semibold mb-2">Conversations</p>
                <h2 className="text-6xl font-black text-white tracking-tight">{conversationsCount}</h2>
              </div>
            </div>
          </div>

          {/* Card 3: Messages */}
          <div className="group relative bg-white/5 backdrop-blur-xl border border-white/10 p-8 rounded-3xl hover:bg-white/10 transition-all duration-500 ease-out hover:-translate-y-2 hover:shadow-[0_8px_30px_rgb(0,0,0,0.12)] hover:shadow-emerald-500/20">
            <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/10 to-transparent opacity-0 group-hover:opacity-100 rounded-3xl transition-opacity duration-500" />
            <div className="relative flex flex-col items-center space-y-6">
              <div className="p-4 bg-emerald-500/10 text-emerald-400 rounded-2xl ring-1 ring-emerald-500/20 group-hover:ring-emerald-400 group-hover:scale-110 transition-all duration-500">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z" />
                </svg>
              </div>
              <div className="text-center">
                <p className="text-sm uppercase tracking-widest text-gray-400 font-semibold mb-2">Total Messages</p>
                <h2 className="text-6xl font-black text-white tracking-tight">{messagesCount}</h2>
              </div>
            </div>
          </div>
        </div>

        <div className="px-4">
          <CampaignForm />
        </div>

        <footer className="mt-20 text-center text-sm text-gray-500">
          <p>
            &copy; {new Date().getFullYear()} Hindware Customer Care. All rights reserved.{' '}
            <Link href="/privacy-policy" className="text-gray-400 hover:text-white transition-colors">
              Privacy Policy
            </Link>
          </p>
        </footer>
      </div>
    </main>
  );
}
