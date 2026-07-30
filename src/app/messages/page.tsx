import React from 'react';
import Link from 'next/link';
import { prisma } from '../../lib/prisma';

export const dynamic = 'force-dynamic';

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; type?: string }>;
}) {
  const { q, type } = await searchParams;
  const query = q?.trim();
  const filterType = type || 'all';

  let userMatch = null;
  let messageMatch = null;
  let conversationMatch = null;

  if (query) {
    // Attempt to find by User (ID, Phone, or Name)
    if (filterType === 'all' || filterType === 'user') {
      userMatch = await prisma.user.findFirst({
        where: {
          OR: [
            { id: query },
            { phoneNumber: { contains: query } },
            { name: { contains: query } }
          ]
        },
        include: {
          conversations: {
            orderBy: { createdAt: 'desc' },
            take: 50,
            include: {
              messages: {
                orderBy: { createdAt: 'asc' },
                take: 100,
              }
            }
          }
        }
      });
    }

    // Attempt to find by Message ID
    if (filterType === 'all' || filterType === 'message') {
      messageMatch = await prisma.message.findFirst({
        where: {
          OR: [
            { id: query },
            { whatsappMessageId: query }
          ]
        },
        include: {
          conversation: {
            include: {
              user: true
            }
          }
        }
      });
    }

    // Attempt to find by Conversation ID
    if (filterType === 'all' || filterType === 'conversation') {
      conversationMatch = await prisma.conversation.findUnique({
        where: { id: query },
        include: {
          user: true,
          messages: {
            orderBy: { createdAt: 'asc' },
            take: 100,
          }
        }
      });
    }
  }

  const hasResults = userMatch || messageMatch || conversationMatch;

  return (
    <main className="min-h-screen bg-[#0B0F19] text-white p-6 relative overflow-hidden font-sans">
      {/* Background Blobs for Glassmorphism Effect */}
      <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] bg-blue-600/10 blur-[120px] rounded-full pointer-events-none" />
      <div className="absolute bottom-[-20%] right-[-10%] w-[50%] h-[50%] bg-purple-600/10 blur-[120px] rounded-full pointer-events-none" />

      <div className="w-full max-w-6xl mx-auto z-10 space-y-12 relative">
        <header className="flex items-center justify-between mt-4">
          <Link href="/" className="text-gray-400 hover:text-white transition-colors flex items-center space-x-2 bg-white/5 hover:bg-white/10 px-4 py-2 rounded-full border border-white/5">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M9.707 16.707a1 1 0 01-1.414 0l-6-6a1 1 0 010-1.414l6-6a1 1 0 011.414 1.414L5.414 9H17a1 1 0 110 2H5.414l4.293 4.293a1 1 0 010 1.414z" clipRule="evenodd" /></svg>
            <span>Back to Dashboard</span>
          </Link>
          <h1 className="text-3xl font-extrabold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-indigo-400 to-purple-400 drop-shadow-sm">
            Lookup Portal
          </h1>
        </header>

        {/* Search Bar */}
        <div className="bg-white/5 backdrop-blur-xl border border-white/10 p-8 rounded-3xl shadow-xl">
          <form method="GET" action="/messages" className="flex flex-col md:flex-row gap-4 items-center">
            
            <div className="w-full md:w-1/4 relative">
              <select
                name="type"
                defaultValue={filterType}
                className="w-full bg-black/40 border border-white/10 text-white rounded-2xl px-4 py-5 focus:outline-none focus:ring-2 focus:ring-blue-500/50 transition-all text-lg appearance-none cursor-pointer"
              >
                <option value="all">Any Type</option>
                <option value="user">User</option>
                <option value="conversation">Conversation</option>
                <option value="message">Message</option>
              </select>
              <div className="absolute inset-y-0 right-4 flex items-center pointer-events-none">
                <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
              </div>
            </div>

            <div className="flex-1 w-full relative">
              <div className="absolute inset-y-0 left-0 pl-5 flex items-center pointer-events-none">
                <svg className="h-6 w-6 text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>
              <input 
                type="text" 
                name="q" 
                defaultValue={query || ""}
                placeholder="Search by Name, Phone, or ID..." 
                className="w-full bg-black/40 border border-white/10 text-white placeholder-gray-500 rounded-2xl pl-14 pr-4 py-5 focus:outline-none focus:ring-2 focus:ring-blue-500/50 transition-all text-lg shadow-inner"
                required
              />
            </div>
            <button type="submit" className="w-full md:w-auto px-10 py-5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold rounded-2xl shadow-[0_0_20px_rgba(79,70,229,0.3)] hover:shadow-[0_0_30px_rgba(79,70,229,0.5)] transition-all active:scale-95 text-lg">
              Search
            </button>
          </form>
        </div>

        {/* Results */}
        {query && (
          <div className="space-y-8 pb-20">
            <h2 className="text-2xl font-bold text-gray-200 ml-2">Search Results for &quot;{query}&quot;</h2>
            
            {!hasResults && (
              <div className="p-12 text-center bg-white/5 border border-white/10 rounded-3xl backdrop-blur-md">
                <div className="inline-block p-4 bg-red-500/10 rounded-full mb-4">
                  <svg className="w-8 h-8 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg>
                </div>
                <p className="text-xl font-medium text-gray-300">No records found matching your query.</p>
                <p className="text-gray-500 mt-2">Try double-checking the ID, name, or phone number.</p>
              </div>
            )}

            {/* User Match */}
            {userMatch && (
              <div className="bg-white/5 backdrop-blur-xl border border-blue-500/30 p-8 rounded-3xl space-y-6 shadow-[0_8px_30px_rgb(0,0,0,0.12)] shadow-blue-500/10">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-center space-x-4">
                    <div className="p-4 bg-blue-500/20 text-blue-400 rounded-2xl ring-1 ring-blue-500/30">
                      <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"></path></svg>
                    </div>
                    <div>
                      <h3 className="text-2xl font-bold text-white">User Record Found</h3>
                      <p className="text-sm text-gray-400 font-mono mt-1">ID: {userMatch.id}</p>
                    </div>
                  </div>
                  <span className="px-4 py-1 bg-blue-500/20 text-blue-400 rounded-full text-sm font-semibold border border-blue-500/20 w-fit">
                    User Match
                  </span>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="bg-black/30 p-5 rounded-2xl border border-white/5">
                    <p className="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-1">Name</p>
                    <p className="text-gray-100 font-medium text-lg">{userMatch.name || 'N/A'}</p>
                  </div>
                  <div className="bg-black/30 p-5 rounded-2xl border border-white/5">
                    <p className="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-1">Phone Number</p>
                    <p className="text-gray-100 font-medium text-lg">{userMatch.phoneNumber}</p>
                  </div>
                  <div className="bg-black/30 p-5 rounded-2xl border border-white/5">
                    <p className="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-1">Joined Date</p>
                    <p className="text-gray-100 font-medium text-lg">{new Date(userMatch.createdAt).toLocaleDateString()}</p>
                  </div>
                  <div className="bg-black/30 p-5 rounded-2xl border border-white/5">
                    <p className="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-1">Conversations</p>
                    <p className="text-gray-100 font-medium text-lg">{userMatch.conversations.length} total</p>
                  </div>
                </div>

                {userMatch.conversations.length > 0 && (
                  <div className="mt-8 space-y-4">
                    <h4 className="text-sm text-gray-400 font-bold uppercase tracking-wider mb-4 flex items-center gap-2">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 8h2a2 2 0 012 2v6a2 2 0 01-2 2h-2v4l-4-4H9a1.994 1.994 0 01-1.414-.586m0 0L11 14h4a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2v4l.586-.586z"></path></svg>
                      Recent Chats (Sessions)
                    </h4>
                    
                    <div className="space-y-3">
                      {userMatch.conversations.map((conv, index) => (
                        <details key={conv.id} className="group bg-black/20 rounded-2xl border border-white/10 overflow-hidden" open={index === 0}>
                          <summary className="p-5 cursor-pointer bg-white/5 hover:bg-white/10 list-none flex justify-between items-center transition-colors">
                            <div className="flex items-center space-x-4">
                              <span className={`w-2.5 h-2.5 rounded-full ${conv.status === 'active' ? 'bg-green-500 shadow-[0_0_10px_#22c55e]' : 'bg-gray-500'}`}></span>
                              <div>
                                <p className="font-semibold text-gray-200">Session from {new Date(conv.startedAt).toLocaleString()}</p>
                                <p className="text-xs text-gray-500 font-mono mt-1">ID: {conv.id} • {conv.messages.length} messages</p>
                              </div>
                            </div>
                            <div className="text-blue-400 bg-blue-500/10 p-2 rounded-full group-open:rotate-180 transition-transform duration-300">
                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                            </div>
                          </summary>
                          
                          <div className="p-6 bg-black/40 border-t border-white/5">
                            {conv.messages.length === 0 ? (
                              <p className="text-gray-500 text-sm italic">No messages in this session.</p>
                            ) : (
                              <div className="space-y-4 max-h-96 overflow-y-auto pr-2 custom-scrollbar">
                                {conv.messages.map(msg => (
                                  <div key={msg.id} className={`flex ${msg.senderType === 'user' ? 'justify-end' : 'justify-start'}`}>
                                    <div className={`max-w-[85%] rounded-2xl px-5 py-4 shadow-lg ${msg.senderType === 'user' ? 'bg-gradient-to-br from-blue-600 to-indigo-600 text-white rounded-br-none' : 'bg-white/10 text-gray-100 rounded-bl-none border border-white/5'}`}>
                                      <p className="text-base leading-relaxed">{msg.content}</p>
                                      <p className={`text-[11px] font-medium mt-2 ${msg.senderType === 'user' ? 'text-blue-200' : 'text-gray-500'} text-right`}>
                                        {new Date(msg.createdAt).toLocaleTimeString()}
                                      </p>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </details>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Conversation Match */}
            {conversationMatch && (
              <div className="bg-white/5 backdrop-blur-xl border border-purple-500/30 p-8 rounded-3xl space-y-6 shadow-[0_8px_30px_rgb(0,0,0,0.12)] shadow-purple-500/10">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-center space-x-4">
                    <div className="p-4 bg-purple-500/20 text-purple-400 rounded-2xl ring-1 ring-purple-500/30">
                      <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 8h2a2 2 0 012 2v6a2 2 0 01-2 2h-2v4l-4-4H9a1.994 1.994 0 01-1.414-.586m0 0L11 14h4a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2v4l.586-.586z"></path></svg>
                    </div>
                    <div>
                      <h3 className="text-2xl font-bold text-white">Conversation Record Found</h3>
                      <p className="text-sm text-gray-400 font-mono mt-1">ID: {conversationMatch.id}</p>
                    </div>
                  </div>
                  <span className="px-4 py-1 bg-purple-500/20 text-purple-400 rounded-full text-sm font-semibold border border-purple-500/20 w-fit">
                    Conversation Match
                  </span>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="bg-black/30 p-5 rounded-2xl border border-white/5">
                    <p className="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-1">Status</p>
                    <p className="text-gray-100 font-medium text-lg flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full ${conversationMatch.status === 'active' ? 'bg-green-500' : 'bg-gray-500'}`}></span>
                      {conversationMatch.status}
                    </p>
                  </div>
                  <div className="bg-black/30 p-5 rounded-2xl border border-white/5">
                    <p className="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-1">Language</p>
                    <p className="text-gray-100 font-medium text-lg uppercase">{conversationMatch.language}</p>
                  </div>
                  <div className="bg-black/30 p-5 rounded-2xl border border-white/5">
                    <p className="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-1">Started At</p>
                    <p className="text-gray-100 font-medium text-lg">{new Date(conversationMatch.startedAt).toLocaleString()}</p>
                  </div>
                  <div className="bg-black/30 p-5 rounded-2xl border border-white/5">
                    <p className="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-1">Message Count</p>
                    <p className="text-gray-100 font-medium text-lg">{conversationMatch.messages.length}</p>
                  </div>
                </div>

                <div className="mt-8 bg-black/20 rounded-2xl p-6 border border-white/5">
                  <h4 className="text-sm text-gray-400 font-bold uppercase tracking-wider mb-6 flex items-center gap-2">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"></path></svg>
                    Message History
                  </h4>
                  <div className="space-y-4 max-h-96 overflow-y-auto pr-2 custom-scrollbar">
                    {conversationMatch.messages.map(msg => (
                      <div key={msg.id} className={`flex ${msg.senderType === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[85%] rounded-2xl px-5 py-4 shadow-lg ${msg.senderType === 'user' ? 'bg-gradient-to-br from-blue-600 to-indigo-600 text-white rounded-br-none' : 'bg-white/10 text-gray-100 rounded-bl-none border border-white/5'}`}>
                          <p className="text-base leading-relaxed">{msg.content}</p>
                          <p className={`text-[11px] font-medium mt-2 ${msg.senderType === 'user' ? 'text-blue-200' : 'text-gray-500'} text-right`}>
                            {new Date(msg.createdAt).toLocaleTimeString()}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Message Match */}
            {messageMatch && (
              <div className="bg-white/5 backdrop-blur-xl border border-emerald-500/30 p-8 rounded-3xl space-y-6 shadow-[0_8px_30px_rgb(0,0,0,0.12)] shadow-emerald-500/10">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-center space-x-4">
                    <div className="p-4 bg-emerald-500/20 text-emerald-400 rounded-2xl ring-1 ring-emerald-500/30">
                      <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"></path></svg>
                    </div>
                    <div>
                      <h3 className="text-2xl font-bold text-white">Specific Message Found</h3>
                      <p className="text-sm text-gray-400 font-mono mt-1">ID: {messageMatch.id}</p>
                    </div>
                  </div>
                  <span className="px-4 py-1 bg-emerald-500/20 text-emerald-400 rounded-full text-sm font-semibold border border-emerald-500/20 w-fit">
                    Message Match
                  </span>
                </div>
                
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="bg-black/30 p-5 rounded-2xl border border-white/5">
                    <p className="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-1">Sender</p>
                    <p className="text-gray-100 font-medium text-lg capitalize flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full ${messageMatch.senderType === 'bot' ? 'bg-purple-500' : 'bg-blue-500'}`}></span>
                      {messageMatch.senderType}
                    </p>
                  </div>
                  <div className="bg-black/30 p-5 rounded-2xl border border-white/5">
                    <p className="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-1">Type</p>
                    <p className="text-gray-100 font-medium text-lg">{messageMatch.messageType}</p>
                  </div>
                  <div className="bg-black/30 p-5 rounded-2xl border border-white/5">
                    <p className="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-1">Timestamp</p>
                    <p className="text-gray-100 font-medium text-lg">{new Date(messageMatch.createdAt).toLocaleString()}</p>
                  </div>
                  <div className="bg-black/30 p-5 rounded-2xl border border-white/5">
                    <p className="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-1">Delivery Status</p>
                    <p className="text-gray-100 font-medium text-lg">{messageMatch.status || 'N/A'}</p>
                  </div>
                </div>

                <div className="bg-black/40 p-6 rounded-2xl border border-white/10 shadow-inner">
                  <p className="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-3">Message Content</p>
                  <p className="text-xl text-white font-medium leading-relaxed">{messageMatch.content}</p>
                </div>
                
                <div className="flex items-center text-sm text-gray-400 bg-white/5 w-fit px-4 py-2 rounded-lg border border-white/5 gap-2">
                  <span>Part of Conversation:</span>
                  <code className="text-emerald-400 font-mono bg-black/20 px-2 py-0.5 rounded">{messageMatch.conversationId}</code>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <style dangerouslySetInnerHTML={{__html: `
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: rgba(255, 255, 255, 0.02);
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(255, 255, 255, 0.1);
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(255, 255, 255, 0.2);
        }
        details > summary {
          list-style: none;
        }
        details > summary::-webkit-details-marker {
          display: none;
        }
      `}} />
    </main>
  );
}
