import { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Privacy Policy | Chatling',
  description: 'Privacy Policy for Chatling, the AI-powered WhatsApp chatbot platform. Learn how we collect, use, and protect your data.',
};

export default function PrivacyPolicyPage() {
  const effectiveDate = '[Effective Date]';
  const companyName = '[Company Name]';
  const emailAddress = '[Email Address]';
  const businessAddress = '[Business Address]';

  const sections = [
    { id: 'introduction', title: '1. Introduction' },
    { id: 'information-we-collect', title: '2. Information We Collect' },
    { id: 'how-we-use-information', title: '3. How We Use Information' },
    { id: 'whatsapp-meta-compliance', title: '4. WhatsApp & Meta Platform Compliance' },
    { id: 'cookies-tracking', title: '5. Cookies & Tracking Technologies' },
    { id: 'data-sharing', title: '6. Data Sharing' },
    { id: 'third-party-services', title: '7. Third-Party Services' },
    { id: 'data-security', title: '8. Data Security' },
    { id: 'data-retention', title: '9. Data Retention' },
    { id: 'user-rights', title: '10. User Rights' },
    { id: 'international-transfers', title: '11. International Data Transfers' },
    { id: 'childrens-privacy', title: '12. Children\'s Privacy' },
    { id: 'changes', title: '13. Changes to This Privacy Policy' },
    { id: 'contact', title: '14. Contact Information' },
  ];

  return (
    <div className="min-h-screen bg-gray-50 text-gray-800 font-sans selection:bg-blue-200">
      <div className="max-w-300 mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20">
        
        {/* Header */}
        <div className="mb-12 max-w-3xl">
          <h1 className="text-4xl lg:text-5xl font-extrabold text-gray-900 tracking-tight mb-4">
            Privacy Policy
          </h1>
          <p className="text-lg text-gray-600">
            Last Updated: {effectiveDate}
          </p>
        </div>

        <div className="flex flex-col lg:flex-row gap-12 relative">
          
          {/* Sticky Table of Contents */}
          <aside className="lg:w-1/4 hidden lg:block">
            <div className="sticky top-12 bg-white rounded-xl shadow-sm border border-gray-100 p-6">
              <h4 className="font-semibold text-gray-900 mb-4 uppercase tracking-wider text-sm">Contents</h4>
              <nav className="flex flex-col space-y-2">
                {sections.map((section) => (
                  <Link 
                    key={section.id} 
                    href={`#${section.id}`}
                    className="text-sm text-gray-600 hover:text-blue-600 hover:underline transition-colors"
                  >
                    {section.title}
                  </Link>
                ))}
              </nav>
            </div>
          </aside>

          {/* Main Content */}
          <article className="lg:w-3/4 bg-white rounded-2xl shadow-sm border border-gray-100 p-6 sm:p-10 lg:p-14 prose prose-blue prose-headings:font-bold prose-h2:text-2xl prose-h2:mt-12 prose-h2:mb-4 prose-h2:text-gray-900 prose-p:text-gray-600 prose-p:leading-relaxed prose-li:text-gray-600 max-w-none">
            
            <section id="introduction">
              <h2 className="mt-0">1. Introduction</h2>
              <p>
                Welcome to Chatling (&quot;we,&quot; &quot;our,&quot; or &quot;us&quot;). We provide an AI-powered WhatsApp chatbot platform designed to help businesses automate and manage customer conversations. This Privacy Policy explains how we collect, use, disclose, and safeguard your information when you visit our website, use our platform, or interact with our services (collectively, the &quot;Services&quot;).
              </p>
              <p>
                By accessing or using our Services, you signify that you have read, understood, and agree to our collection, storage, use, and disclosure of your personal information as described in this Privacy Policy.
              </p>
            </section>

            <section id="information-we-collect">
              <h2>2. Information We Collect</h2>
              <p>We collect information that identifies, relates to, describes, or could reasonably be linked to you. The types of data we collect include:</p>
              <ul>
                <li><strong>Account Information:</strong> Name, email address, password, and billing information provided during registration.</li>
                <li><strong>Business Information:</strong> Company name, website URL, industry, and team member details.</li>
                <li><strong>Contact Details:</strong> Information provided when you contact customer support or subscribe to our newsletter.</li>
                <li><strong>WhatsApp Conversation Metadata:</strong> Data necessary to route and process messages via the official Meta WhatsApp Cloud API (e.g., sender phone numbers, timestamps, message statuses).</li>
                <li><strong>Technical Information:</strong> IP address, browser type, operating system, device identifiers, and platform usage data collected automatically via cookies and similar technologies.</li>
              </ul>
            </section>

            <section id="how-we-use-information">
              <h2>3. How We Use Information</h2>
              <p>We use the information we collect for the following purposes:</p>
              <ul>
                <li>To provide, maintain, and improve our AI chatbot platform.</li>
                <li>To facilitate and process messages through the Meta WhatsApp Cloud API.</li>
                <li>To process payments and manage your subscription.</li>
                <li>To analyze platform usage and optimize AI model performance.</li>
                <li>To communicate with you, including sending technical notices, security alerts, and support messages.</li>
                <li>To comply with legal obligations and enforce our Terms of Service.</li>
              </ul>
            </section>

            <section id="whatsapp-meta-compliance">
              <h2>4. WhatsApp & Meta Platform Compliance</h2>
              <p>
                Chatling integrates directly with the official Meta WhatsApp Cloud API. By using our Services, you acknowledge that message transmission is subject to Meta&apos;s privacy policies and terms of service. 
              </p>
              <p>
                <strong>Client Responsibility:</strong> As a business using Chatling, you act as the Data Controller for your customers&apos; data. You remain solely responsible for obtaining necessary consents from your end-users, maintaining your own privacy policies, and complying with all applicable privacy laws (such as GDPR, CCPA) regarding the conversations you process through our platform.
              </p>
            </section>

            <section id="cookies-tracking">
              <h2>5. Cookies & Tracking Technologies</h2>
              <p>
                We use cookies, web beacons, and similar tracking technologies to track activity on our Services and hold certain information. These technologies help us remember your preferences, understand how you navigate our platform, and improve user experience. You can instruct your browser to refuse all cookies or to indicate when a cookie is being sent, though some parts of our Service may not function properly without them.
              </p>
            </section>

            <section id="data-sharing">
              <h2>6. Data Sharing</h2>
              <p><strong>We do not sell your personal data.</strong> We may share your information in the following limited circumstances:</p>
              <ul>
                <li><strong>Service Providers:</strong> With third-party vendors who perform services on our behalf (e.g., cloud hosting, payment processing, AI language models).</li>
                <li><strong>Legal Compliance:</strong> When required by law, subpoena, or other legal processes, or to protect the rights, property, or safety of Chatling, our users, or others.</li>
                <li><strong>Business Transfers:</strong> In connection with any merger, sale of company assets, financing, or acquisition of all or a portion of our business.</li>
              </ul>
            </section>

            <section id="third-party-services">
              <h2>7. Third-Party Services</h2>
              <p>
                Our platform utilizes third-party APIs (including Meta&apos;s WhatsApp Cloud API and generative AI providers) to deliver its core functionality. These third parties have their own privacy policies governing how they handle data. We encourage you to review the privacy policies of any third-party services integrated into your Chatling workflows.
              </p>
            </section>

            <section id="data-security">
              <h2>8. Data Security</h2>
              <p>
                We implement commercially reasonable technical and organizational measures to protect your data against unauthorized access, loss, destruction, or alteration. These measures include encryption in transit (HTTPS/TLS) and at rest, secure database infrastructure, and strict access controls. However, no method of transmission over the Internet is 100% secure, and we cannot guarantee absolute security.
              </p>
            </section>

            <section id="data-retention">
              <h2>9. Data Retention</h2>
              <p>
                We retain your personal information and conversation metadata only for as long as necessary to fulfill the purposes outlined in this Privacy Policy, unless a longer retention period is required or permitted by law. Once data is no longer necessary, it is securely deleted or anonymized.
              </p>
            </section>

            <section id="user-rights">
              <h2>10. User Rights</h2>
              <p>Depending on your location (e.g., under the GDPR or CCPA), you may have the following rights regarding your personal data:</p>
              <ul>
                <li>The right to access and request copies of your personal data.</li>
                <li>The right to rectify inaccurate or incomplete data.</li>
                <li>The right to request the deletion of your personal data (Right to be Forgotten).</li>
                <li>The right to restrict or object to the processing of your data.</li>
                <li>The right to data portability.</li>
              </ul>
              <p>To exercise these rights, please contact us using the information provided in Section 14.</p>
            </section>

            <section id="international-transfers">
              <h2>11. International Data Transfers</h2>
              <p>
                Your information may be transferred to—and maintained on—computers located outside of your state, province, country, or other governmental jurisdiction where the data protection laws may differ. If you are located outside the United States and choose to use our Services, please note that we transfer the data to the United States and process it there in accordance with legally compliant transfer mechanisms.
              </p>
            </section>

            <section id="childrens-privacy">
              <h2>12. Children&apos;s Privacy</h2>
              <p>
                Our Services are intended for business use and are not directed to individuals under the age of 16. We do not knowingly collect personally identifiable information from anyone under 16. If we become aware that we have collected personal data from children without verification of parental consent, we take steps to remove that information from our servers.
              </p>
            </section>

            <section id="changes">
              <h2>13. Changes to This Privacy Policy</h2>
              <p>
                We may update our Privacy Policy from time to time. We will notify you of any material changes by posting the new Privacy Policy on this page and updating the &quot;Last Updated&quot; date at the top. We encourage you to review this Privacy Policy periodically for any changes.
              </p>
            </section>

            <section id="contact">
              <h2>14. Contact Information</h2>
              <p>If you have any questions, concerns, or requests regarding this Privacy Policy or our data practices, please contact us at:</p>
              <div className="bg-gray-50 p-6 rounded-lg mt-4 border border-gray-100">
                <p className="mb-1"><strong>{companyName}</strong></p>
                <p className="mb-1">Email: <a href={`mailto:${emailAddress}`} className="text-blue-600 hover:underline">{emailAddress}</a></p>
                <p className="mb-0">Address: {businessAddress}</p>
              </div>
            </section>

          </article>
        </div>
      </div>
    </div>
  );
}
