import React from 'react';
import Link from 'next/link';

export default function Home() {
  return (
    <main className="min-h-screen p-10 font-sans text-gray-800 bg-gray-50">
      <div className="max-w-4xl mx-auto space-y-8">
        <h1 className="text-4xl font-bold text-blue-600">WhatsApp Cloud API Demo</h1>
        
        <section className="p-6 bg-white rounded-lg shadow">
          <h2 className="text-2xl font-semibold mb-4 text-gray-700">Webhook Status</h2>
          <div className="flex items-center space-x-2 text-green-600">
            <span className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-green-500"></span>
            </span>
            <span className="font-medium">Ready to receive webhook events</span>
          </div>
        </section>

        <section className="p-6 bg-white rounded-lg shadow">
          <h2 className="text-2xl font-semibold mb-4 text-gray-700">Instructions: Configuring Meta Webhook</h2>
          <ol className="list-decimal list-inside space-y-3 text-gray-600">
            <li>Go to your Meta App Dashboard and navigate to <strong>WhatsApp &gt; Configuration</strong>.</li>
            <li>Click on <strong>Edit</strong> in the Webhook section.</li>
            <li>For <strong>Callback URL</strong>, provide your publicly accessible URL ending in <code>/api/webhook</code> (e.g., using ngrok).</li>
            <li>For <strong>Verify Token</strong>, enter the token you set in your <code>.env.local</code> file.</li>
            <li>Click <strong>Verify and Save</strong>.</li>
            <li>Under <strong>Webhook fields</strong>, click <strong>Manage</strong> and subscribe to the <code>messages</code> field.</li>
          </ol>
        </section>
        <footer className="mt-12 text-center text-sm text-gray-500">
          <p>
            &copy; {new Date().getFullYear()} Chatling. All rights reserved.{' '}
            <Link href="/privacy-policy" className="text-blue-500 hover:underline">
              Privacy Policy
            </Link>
          </p>
        </footer>
      </div>
    </main>
  );
}
