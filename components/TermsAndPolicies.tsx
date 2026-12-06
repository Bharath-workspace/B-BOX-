import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, FileText, Shield, AlertTriangle, Upload, Copyright, 
  Server, Cpu, Lock, Activity, HelpCircle, CreditCard, 
  RefreshCw, Mail, Search, ArrowUp, ChevronRight, CheckCircle2,
  ExternalLink
} from 'lucide-react';
import Logo from './Logo';
import { useTypingGlow } from '../utils/useTypingGlow';

export type PolicySectionId = 
  | 'terms'
  | 'privacy'
  | 'safety'
  | 'content'
  | 'intellectual'
  | 'thirdparty'
  | 'api'
  | 'account'
  | 'availability'
  | 'disclaimer'
  | 'future'
  | 'updates'
  | 'contact';

interface TermsAndPoliciesProps {
  isOpen: boolean;
  onClose: () => void;
  theme: 'light' | 'dark';
  uiStyle?: 'glass' | 'classic';
  initialSection?: PolicySectionId;
}

interface NavItem {
  id: PolicySectionId;
  label: string;
  icon: React.ReactNode;
}

const POLICY_NAV_ITEMS: NavItem[] = [
  { id: 'terms', label: 'Terms of Service', icon: <FileText className="w-4 h-4" /> },
  { id: 'privacy', label: 'Privacy Policy', icon: <Shield className="w-4 h-4" /> },
  { id: 'safety', label: 'AI Usage & Safety', icon: <AlertTriangle className="w-4 h-4" /> },
  { id: 'content', label: 'User Content', icon: <Upload className="w-4 h-4" /> },
  { id: 'intellectual', label: 'Intellectual Property', icon: <Copyright className="w-4 h-4" /> },
  { id: 'thirdparty', label: 'Third-Party Services', icon: <Server className="w-4 h-4" /> },
  { id: 'api', label: 'API & Usage Limits', icon: <Cpu className="w-4 h-4" /> },
  { id: 'account', label: 'Account & Security', icon: <Lock className="w-4 h-4" /> },
  { id: 'availability', label: 'Service Availability', icon: <Activity className="w-4 h-4" /> },
  { id: 'disclaimer', label: 'AI Disclaimer', icon: <HelpCircle className="w-4 h-4" /> },
  { id: 'future', label: 'Future Plans & Payments', icon: <CreditCard className="w-4 h-4" /> },
  { id: 'updates', label: 'Policy Updates', icon: <RefreshCw className="w-4 h-4" /> },
  { id: 'contact', label: 'Contact Information', icon: <Mail className="w-4 h-4" /> },
];

const TermsAndPolicies: React.FC<TermsAndPoliciesProps> = ({
  isOpen,
  onClose,
  theme,
  uiStyle = 'glass',
  initialSection = 'terms'
}) => {
  const isGlass = uiStyle === 'glass';
  const [activeSection, setActiveSection] = useState<PolicySectionId>(initialSection);
  const [searchQuery, setSearchQuery] = useState('');
  const [showScrollTop, setShowScrollTop] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const searchGlow = useTypingGlow();

  // Section Refs for smooth scrolling
  const sectionRefs = useRef<Record<PolicySectionId, HTMLElement | null>>({
    terms: null,
    privacy: null,
    safety: null,
    content: null,
    intellectual: null,
    thirdparty: null,
    api: null,
    account: null,
    availability: null,
    disclaimer: null,
    future: null,
    updates: null,
    contact: null,
  });

  useEffect(() => {
    if (isOpen) {
      setActiveSection(initialSection);
      setTimeout(() => {
        scrollToSection(initialSection);
      }, 150);
    }
  }, [isOpen, initialSection]);

  const scrollToSection = (id: PolicySectionId) => {
    setActiveSection(id);
    const targetEl = sectionRefs.current[id];
    if (targetEl && scrollContainerRef.current) {
      const containerTop = scrollContainerRef.current.getBoundingClientRect().top;
      const targetTop = targetEl.getBoundingClientRect().top;
      const relativeTop = targetTop - containerTop + scrollContainerRef.current.scrollTop;
      
      scrollContainerRef.current.scrollTo({
        top: relativeTop - 20,
        behavior: 'smooth'
      });
    }
  };

  const handleScroll = () => {
    if (!scrollContainerRef.current) return;
    const scrollTop = scrollContainerRef.current.scrollTop;
    setShowScrollTop(scrollTop > 400);

    // Auto-detect active section on scroll
    const containerTop = scrollContainerRef.current.getBoundingClientRect().top;
    let currentActive: PolicySectionId = activeSection;

    for (const item of POLICY_NAV_ITEMS) {
      const el = sectionRefs.current[item.id];
      if (el) {
        const rect = el.getBoundingClientRect();
        if (rect.top - containerTop <= 120 && rect.bottom - containerTop > 40) {
          currentActive = item.id;
        }
      }
    }
    if (currentActive !== activeSection) {
      setActiveSection(currentActive);
    }
  };

  const scrollToTop = () => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const filterMatches = (text: string) => {
    if (!searchQuery.trim()) return true;
    return text.toLowerCase().includes(searchQuery.toLowerCase());
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div 
          key="terms-policies-wrapper"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[250] flex items-center justify-center p-3 sm:p-6 overflow-hidden"
        >
          {/* Backdrop */}
          <motion.div
            key="terms-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className={`absolute inset-0 backdrop-blur-md ${theme === 'dark' ? 'bg-black/70' : 'bg-slate-900/25'}`}
          />

          {/* Modal Container */}
          <motion.div
            key="terms-modal-container"
            initial={{ opacity: 0, scale: 0.96, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 15 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className={`relative w-full max-w-6xl h-[92vh] max-h-[850px] rounded-[32px] sm:rounded-[40px] shadow-2xl overflow-hidden flex flex-col transition-colors duration-300 ${
              isGlass
                ? `glass-panel-elevated ${theme === 'dark' ? 'text-slate-100' : 'text-slate-900'}`
                : theme === 'dark' ? 'bg-[#06080d] text-slate-100 border border-slate-800' : 'bg-white text-slate-900 border border-slate-200/80'
            }`}
          >
          {/* Header Bar */}
          <div className={`px-6 sm:px-10 py-6 border-b flex flex-col md:flex-row md:items-center justify-between gap-4 shrink-0 transition-colors ${
            isGlass
              ? theme === 'dark' ? 'bg-black/35 border-white/10' : 'bg-white/45 border-white/80'
              : theme === 'dark' ? 'bg-[#0c0e14] border-slate-800/80' : 'bg-slate-50/80 border-slate-200/70'
          }`}>
            <div className="flex items-center gap-4">
              <Logo className="w-10 h-10 shrink-0" />
              <div>
                <div className="flex items-center gap-2.5">
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight">B BOX AI</h1>
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                    theme === 'dark' ? 'bg-blue-500/15 text-blue-400 border border-blue-500/25' : 'bg-blue-50/90 text-blue-600 border border-blue-200/70'
                  }`}>
                    Terms & Policies
                  </span>
                </div>
                <div className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-medium mt-1 ${
                  theme === 'dark' ? 'text-slate-400' : 'text-slate-500'
                }`}>
                  <span>Policy Version: <strong>2.3</strong></span>
                  <span className="opacity-40">•</span>
                  <span>Effective Date: <strong>November 18, 2026</strong></span>
                  <span className="opacity-40">•</span>
                  <span>Last Updated: <strong>December 4, 2026</strong></span>
                </div>
              </div>
            </div>

            {/* Search + Actions */}
            <div className="flex items-center gap-3">
              <div
                {...(isGlass ? searchGlow.wrapperProps : {})}
                className="search-glow-wrapper rounded-2xl w-full md:w-64"
              >
                {isGlass && <div className="search-glow-backdrop rounded-2xl" />}
                <div className={`search-glow-surface relative flex items-center rounded-2xl border px-3 py-2 w-full transition-all ${
                  isGlass
                    ? 'glass-input'
                    : theme === 'dark' ? 'bg-[#080a0f] border-slate-800 focus-within:border-blue-500/50' : 'bg-white border-slate-200 focus-within:border-blue-500/40'
                }`}>
                  <Search className="w-4 h-4 text-slate-400 shrink-0 mr-2" />
                  <input
                    type="text"
                    placeholder="Search legal terms..."
                    value={searchQuery}
                    {...(isGlass ? searchGlow.inputProps : {})}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      if (isGlass) searchGlow.triggerTypingGlow(e.currentTarget, e.target.value.length);
                    }}
                    className="w-full bg-transparent text-xs outline-none font-medium placeholder:text-slate-400"
                  />
                  {searchQuery && (
                    <button onClick={() => setSearchQuery('')} className="p-0.5 hover:opacity-70 cursor-pointer">
                      <X className="w-3.5 h-3.5 text-slate-400" />
                    </button>
                  )}
                </div>
              </div>

              <button
                onClick={onClose}
                className={`p-2.5 rounded-2xl border transition-all active:scale-95 shrink-0 cursor-pointer ${
                  isGlass
                    ? 'glass-btn-grey'
                    : theme === 'dark' ? 'bg-[#0e1118] border-slate-800 text-slate-300 hover:text-white hover:bg-slate-800' : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Body Area */}
          <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
            {/* Sidebar Navigation */}
            <div className={`w-full md:w-72 border-r p-4 sm:p-5 flex flex-col shrink-0 overflow-y-auto max-md:max-h-36 max-md:border-b max-md:border-r-0 ${
              isGlass
                ? theme === 'dark' ? 'bg-black/25 border-white/10' : 'bg-white/35 border-white/70'
                : theme === 'dark' ? 'bg-[#080a0f] border-slate-800' : 'bg-[#fafafa] border-slate-100'
            }`}>
              <div className="text-[10px] font-bold uppercase tracking-widest px-3 mb-2 opacity-50 max-md:hidden">
                Document Sections
              </div>
              <nav className="space-y-1 max-md:flex max-md:space-y-0 max-md:gap-2 max-md:overflow-x-auto max-md:pb-1">
                {POLICY_NAV_ITEMS.map((item) => {
                  const isActive = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => scrollToSection(item.id)}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-xs font-semibold transition-all duration-200 text-left shrink-0 max-md:w-auto max-md:py-1.5 ${
                        isActive
                          ? isGlass
                            ? 'glass-btn-primary'
                            : theme === 'dark'
                              ? 'bg-blue-600/15 text-blue-400 border border-blue-500/30 shadow-sm'
                              : 'bg-blue-50 text-blue-600 border border-blue-200/80 shadow-sm'
                          : theme === 'dark'
                            ? 'text-slate-400 hover:text-slate-100 hover:bg-white/5'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span className={`transition-colors ${isActive ? (isGlass ? 'text-white' : theme === 'dark' ? 'text-blue-400' : 'text-blue-600') : 'text-slate-400'}`}>
                          {item.icon}
                        </span>
                        <span className="truncate">{item.label}</span>
                      </div>
                      <ChevronRight className={`w-3.5 h-3.5 opacity-40 max-md:hidden transition-transform ${isActive ? `translate-x-0.5 opacity-100 ${isGlass ? 'text-white' : 'text-blue-500'}` : ''}`} />
                    </button>
                  );
                })}
              </nav>

              <div className={`mt-auto pt-6 border-t px-3 max-md:hidden ${theme === 'dark' ? 'border-white/10' : 'border-slate-200/60'}`}>
                <div className={`p-3.5 rounded-2xl border text-xs space-y-1.5 ${
                  isGlass
                    ? 'glass-surface text-slate-700 dark:text-slate-300'
                    : theme === 'dark' ? 'bg-[#0c0e14] border-slate-800 text-slate-300' : 'bg-blue-50/40 border-blue-100 text-slate-700'
                }`}>
                  <div className="flex items-center gap-2 font-bold text-blue-500 text-[11px] uppercase tracking-wider">
                    <CheckCircle2 className="w-4 h-4" /> Official Draft
                  </div>
                  <p className="text-[11px] leading-relaxed opacity-80">
                    Centralized policy registry. Updates publish automatically across B BOX AI.
                  </p>
                </div>
              </div>
            </div>

            {/* Scrollable Document Content */}
            <div
              ref={scrollContainerRef}
              onScroll={handleScroll}
              className="flex-1 overflow-y-auto p-6 sm:p-10 space-y-12 scroll-smooth relative"
            >
              {/* Top Banner Notice */}
              <div className={`p-5 rounded-3xl border flex items-start gap-3.5 text-xs font-medium leading-relaxed ${
                isGlass
                  ? 'glass-surface text-slate-700 dark:text-slate-300'
                  : theme === 'dark' ? 'bg-blue-950/20 border-blue-900/40 text-slate-300' : 'bg-blue-50/60 border-blue-100 text-slate-700'
              }`}>
                <HelpCircle className="w-5 h-5 text-blue-500 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-sm text-blue-600 dark:text-blue-400 mb-1">Centralized Policy Document</p>
                  <p>
                    By accessing or using B BOX AI, you acknowledge that you have read, understood, and agreed to the Terms of Service, Privacy Policy, and associated guidelines below.
                  </p>
                </div>
              </div>

              {/* 1. TERMS OF SERVICE */}
              <section
                ref={(el) => { sectionRefs.current.terms = el; }}
                className={`space-y-6 scroll-mt-6 ${!filterMatches('terms of service about eligibility account acceptable use ai responses high-impact') ? 'hidden' : ''}`}
              >
                <div className="border-b pb-4 border-slate-200/80 dark:border-slate-800">
                  <div className="flex items-center gap-2 text-xs font-bold text-blue-500 uppercase tracking-widest mb-1">
                    <FileText className="w-4 h-4" /> Section 01
                  </div>
                  <h2 className="text-2xl font-bold tracking-tight">B BOX AI TERMS OF SERVICE</h2>
                  <div className="text-xs opacity-60 mt-1 font-medium">
                    Effective Date: November 18, 2026 | Last Updated: November 18, 2026
                  </div>
                </div>

                <div className="prose prose-slate dark:prose-invert max-w-none text-sm leading-relaxed space-y-4">
                  <p>
                    Welcome to B BOX AI. These Terms of Service ("Terms") govern your access to and use of B BOX AI and its related features and services.
                  </p>
                  <p>
                    By creating an account, signing in, or using B BOX AI where legally applicable, you acknowledge that you have read and understood these Terms and agree to be bound by them. If you do not agree with these Terms, please do not use the service.
                  </p>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">1. About B BOX AI</h3>
                  <p>
                    B BOX AI is an artificial-intelligence platform providing conversational assistance, research and analysis, creative writing, a multi-file programming workspace with sandboxed code preview/execution, <strong>B-Box Interactive 3D Learning</strong> real-time WebGL simulations in General Assistant and Research &amp; Analysis, file and archive inspection, and multimodal image generation/analysis. Features may be added, modified, improved, suspended or discontinued over time.
                  </p>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">2. Eligibility</h3>
                  <p>
                    You may use B BOX AI only if you are legally permitted to use the service under the laws applicable to you. Certain features or services may have additional eligibility requirements. Where applicable, parental or guardian requirements may apply to younger users. B BOX AI will establish and publish specific age and eligibility requirements based on the jurisdictions in which the service is offered.
                  </p>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">3. Your Account</h3>
                  <p>
                    You are responsible for maintaining the security of your account and authentication information. You should not knowingly share your account credentials with unauthorized individuals. You are responsible for activity occurring through your account to the extent permitted by applicable law. If you believe your account has been compromised, contact B BOX AI through the official support channel.
                  </p>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">4. Acceptable Use</h3>
                  <p>You agree not to use B BOX AI for unlawful, fraudulent, abusive, malicious or unauthorized purposes. You must not use the service to:</p>
                  <ul className="list-disc pl-5 space-y-1">
                    <li>Gain unauthorized access to systems, accounts or data.</li>
                    <li>Commit or facilitate fraud or scams.</li>
                    <li>Steal credentials or personal information.</li>
                    <li>Distribute or deploy malicious software.</li>
                    <li>Circumvent security or access controls.</li>
                    <li>Abuse or harass other users.</li>
                    <li>Violate another person's privacy.</li>
                    <li>Infringe intellectual-property rights.</li>
                    <li>Disrupt or overload the service.</li>
                    <li>Circumvent usage limits or technical restrictions.</li>
                    <li>Use automated methods to abuse or excessively consume the service.</li>
                    <li>Engage in activity that violates applicable laws.</li>
                  </ul>
                  <p>B BOX AI may restrict or suspend access where reasonably necessary to protect users, the service, or third parties, subject to applicable law.</p>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">5. AI-Generated Responses</h3>
                  <p>
                    B BOX AI uses artificial-intelligence systems to generate responses and content. AI systems can make mistakes. Responses may occasionally contain inaccurate, incomplete, outdated or inappropriate information. You should independently verify important information before relying on it.
                  </p>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">6. High-Impact Decisions</h3>
                  <p>
                    B BOX AI should not be treated as a substitute for qualified professional advice. Do not rely solely on B BOX AI for important medical, legal, financial, safety, educational, employment or other high-impact decisions. Where appropriate, consult a qualified professional or another authoritative source.
                  </p>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">7. User Content</h3>
                  <p>
                    You may provide prompts, text, images, files and other content to B BOX AI. You remain responsible for ensuring that you have the necessary rights, permissions and legal authority to provide such content. You must not knowingly upload content that violates applicable laws or the rights of others. B BOX AI may process submitted content as necessary to provide the requested functionality, subject to the applicable Privacy Policy and technical architecture of the service.
                  </p>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">8. Generated Content</h3>
                  <p>
                    B BOX AI may generate text, images, code and other content in response to user requests. AI-generated output may not always be unique, accurate or suitable for every purpose. You are responsible for reviewing generated content before using, publishing, distributing or relying upon it. Third-party rights may apply to certain generated or transformed content.
                  </p>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">9. Intellectual Property</h3>
                  <p>
                    B BOX AI and its underlying software, branding, logos, interfaces and original materials may be protected by intellectual-property laws. Except where otherwise stated, B BOX AI does not grant you ownership of its trademarks, software, branding or proprietary materials. You retain rights you already possess in your own content, subject to applicable law and any rights necessary for B BOX AI to provide its services. Third-party content and intellectual-property rights remain with their respective owners.
                  </p>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">10. Third-Party Services</h3>
                  <p>
                    Certain B BOX AI features may depend on third-party services, APIs, infrastructure or AI providers. These third-party systems may have their own terms, policies, limitations and availability requirements. B BOX AI does not control third-party services and cannot guarantee their continuous availability.
                  </p>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">11. API, Quotas and Usage Limits</h3>
                  <p>
                    Some B BOX AI functionality may depend on external APIs or infrastructure that impose usage limits, quotas, rate limits or other technical restrictions. Availability of certain features may therefore vary. Usage limits may change as infrastructure, providers, plans or service requirements change. B BOX AI will not represent that free or other usage is unlimited unless such usage is actually offered.
                  </p>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">12. Service Availability</h3>
                  <p>
                    B BOX AI is intended to provide a reliable service, but uninterrupted availability cannot be guaranteed. Temporary interruptions may occur because of:
                  </p>
                  <ul className="list-disc pl-5 space-y-1">
                    <li>Maintenance</li>
                    <li>Software updates</li>
                    <li>Network problems</li>
                    <li>Infrastructure failures</li>
                    <li>Third-party outages</li>
                    <li>API limitations</li>
                    <li>Security incidents</li>
                    <li>Events outside reasonable control</li>
                  </ul>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">13. Changes to the Service</h3>
                  <p>
                    B BOX AI may add, modify, improve, restrict or discontinue features when reasonably necessary. Where required by applicable law, users will receive appropriate notice of material changes.
                  </p>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">14. Suspension and Termination</h3>
                  <p>
                    B BOX AI may restrict, suspend or terminate access where reasonably necessary, including in cases involving serious violations of these Terms, fraud, abuse, security threats, unauthorized access, illegal activity, or attempts to circumvent service protections. Any action will be subject to applicable law.
                  </p>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">15. Disclaimers</h3>
                  <p>
                    To the maximum extent permitted by applicable law, B BOX AI is provided on an "as available" and "as is" basis. B BOX AI does not guarantee that every response will be accurate, every generated image will match the requested result, every feature will always be available, the service will always be uninterrupted, or AI output will be suitable for every purpose.
                  </p>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">16. Limitation of Liability</h3>
                  <p>
                    To the maximum extent permitted by applicable law, B BOX AI and its operators will not be liable for losses or damages arising from use of the service beyond liabilities that cannot lawfully be excluded or limited. Nothing in these Terms is intended to exclude or limit liability where such exclusion or limitation is prohibited by applicable law.
                  </p>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">17. Indemnification</h3>
                  <p>
                    To the extent permitted by applicable law, users may be responsible for claims, losses or expenses arising from their unlawful use of B BOX AI, violation of these Terms, or infringement of third-party rights.
                  </p>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">18. Events Outside Reasonable Control</h3>
                  <p>
                    B BOX AI will not be responsible for certain failures or delays caused by circumstances outside reasonable control, including major infrastructure failures, natural disasters, widespread network disruptions or third-party service outages, subject to applicable law.
                  </p>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">19. Governing Law</h3>
                  <p>
                    These Terms are governed by the applicable laws of the jurisdiction in which B BOX AI operates, without regard to conflict-of-law principles, except where mandatory consumer protection laws in your country of residence grant non-waivable statutory rights.
                  </p>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">20. Contact</h3>
                  <p>
                    For questions regarding these Terms, contact: <strong className="text-blue-500">support@bbox.ai</strong>
                  </p>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">21. Changes to These Terms</h3>
                  <p>
                    We may update these Terms from time to time to reflect changes to B BOX AI, our services, our practices or applicable legal requirements. When material changes are made, we will provide appropriate notice where required. The "Last Updated" date will be updated whenever the Terms are revised.
                  </p>
                </div>
              </section>

              {/* 2. PRIVACY POLICY */}
              <section
                ref={(el) => { sectionRefs.current.privacy = el; }}
                className={`space-y-6 pt-6 border-t border-slate-200/80 dark:border-slate-800 ${!filterMatches('privacy policy process data retention deletion security rights') ? 'hidden' : ''}`}
              >
                <div className="border-b pb-4 border-slate-200/80 dark:border-slate-800">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-500 uppercase tracking-widest mb-1">
                    <Shield className="w-4 h-4" /> Section 02
                  </div>
                  <h2 className="text-2xl font-bold tracking-tight">B BOX AI PRIVACY POLICY</h2>
                  <div className="text-xs opacity-60 mt-1 font-medium">
                    Effective Date: November 18, 2026 | Last Updated: November 18, 2026
                  </div>
                </div>

                <div className="prose prose-slate dark:prose-invert max-w-none text-sm leading-relaxed space-y-4">
                  <p>
                    B BOX AI respects your privacy and aims to be transparent about how information is processed when you use our services.
                  </p>
                  <p>
                    This Privacy Policy explains what information B BOX AI may collect or process, why it may be processed, and the choices that may be available to users.
                  </p>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">1. Information We May Process</h3>
                  <p>Depending on the features you use and the actual technical implementation of B BOX AI, information may include:</p>
                  <ul className="list-disc pl-5 space-y-1">
                    <li>Account information</li>
                    <li>Authentication information</li>
                    <li>Prompts and conversations</li>
                    <li>Images and files submitted by users</li>
                    <li>Generated content</li>
                    <li>Usage information</li>
                    <li>Device or technical information</li>
                    <li>Diagnostic and performance information</li>
                  </ul>
                  <p className="text-xs opacity-75 italic">
                    Note: Only collect or process information that is actually necessary for the relevant functionality.
                  </p>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">2. How We Use Information</h3>
                  <p>Information may be processed to:</p>
                  <ul className="list-disc pl-5 space-y-1">
                    <li>Provide requested AI functionality.</li>
                    <li>Process user prompts and generate requested content.</li>
                    <li>Process uploaded files or images.</li>
                    <li>Maintain user accounts and service reliability.</li>
                    <li>Detect and prevent abuse, protect security, and troubleshoot technical problems.</li>
                    <li>Improve service performance where permitted and comply with legal obligations.</li>
                  </ul>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">3. AI Processing</h3>
                  <p>
                    Some B BOX AI features may use third-party AI providers or infrastructure. When such providers are used, information may be transmitted or processed as necessary to provide the requested functionality. The exact providers and processing practices are disclosed accurately based on the application's actual implementation.
                  </p>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">4. Uploaded Content</h3>
                  <p>
                    If users upload images, files or other content, B BOX AI may process that content to provide the requested feature. Users should only upload content they have permission to use. Retention and deletion of uploaded content follows the actual technical implementation and applicable law.
                  </p>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">5. Conversation Data</h3>
                  <p>
                    If B BOX AI stores conversation history, user preferences and account settings are securely stored using encrypted database services. Users may clear conversation records or local memory at any time through the Settings menu.
                  </p>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">6. Data Retention</h3>
                  <p>
                    B BOX AI retains data strictly for as long as needed to deliver the features you actively use:
                  </p>
                  <ul className="list-disc pl-5 space-y-1">
                    <li><strong>Guest Sessions & UI Preferences</strong>: Stored locally in your browser's <code className="text-xs">localStorage</code> (including conversation history, theme, and glass/classic preference) until you clear site data or reset chats.</li>
                    <li><strong>Signed-In Sessions & Uploads</strong>: Stored in Firebase Firestore and Firebase Storage under your authenticated user ID until you delete individual chats or use Clear History in Settings.</li>
                    <li><strong>Attachment Optimization</strong>: Large images are automatically compressed client-side prior to transmission to reduce bandwidth and speed up multimodal analysis.</li>
                  </ul>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">7. Data Deletion</h3>
                  <p>
                    You can delete individual conversations from the sidebar drawer at any time, purge all stored chats and local memory from <strong>Settings &rarr; Clear All Conversations</strong>, or submit an account deletion request to <strong className="text-emerald-500">privacy@bbox.ai</strong>.
                  </p>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">8. Data Security</h3>
                  <p>
                    B BOX AI uses reasonable technical and organizational measures designed to protect information, including HTTPS transport encryption and server-side API key isolation. However, no method of transmission or storage can guarantee absolute security. Users should protect their account credentials and avoid sharing sensitive information unnecessarily.
                  </p>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">9. Third-Party Providers</h3>
                  <p>
                    B BOX AI relies on Google Cloud &amp; Gemini API services for AI inference and grounding, and Firebase Authentication / Firestore / Storage for optional cloud account persistence.
                  </p>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">10. Children's Privacy</h3>
                  <p>
                    B BOX AI is not directed at children under 13 (or the minimum digital-consent age in your jurisdiction). Users below the minimum age may only use the service under direct parental or legal guardian supervision where permitted by applicable law.
                  </p>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">11. Your Privacy Rights</h3>
                  <p>
                    Depending on applicable law and location, users may have rights relating to their personal information, including rights to access, correct, delete, or restrict processing. Contact: <strong className="text-emerald-500">privacy@bbox.ai</strong>.
                  </p>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">12. International Data Processing</h3>
                  <p>
                    Prompts, uploaded media, and account records may be processed on Google Cloud and Firebase infrastructure located across regions operated by Google Cloud. Appropriate safeguards and transport encryption are applied to protect data across regions.
                  </p>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">13. Changes to This Privacy Policy</h3>
                  <p>
                    We may update this Privacy Policy when our services, data practices, technology or legal requirements change. The "Last Updated" date will always identify the latest version.
                  </p>
                </div>
              </section>

              {/* 3. AI USAGE & SAFETY POLICY */}
              <section
                ref={(el) => { sectionRefs.current.safety = el; }}
                className={`space-y-6 pt-6 border-t border-slate-200/80 dark:border-slate-800 ${!filterMatches('ai usage safety prohibited restricted fraud scams') ? 'hidden' : ''}`}
              >
                <div className="border-b pb-4 border-slate-200/80 dark:border-slate-800">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-500 uppercase tracking-widest mb-1">
                    <AlertTriangle className="w-4 h-4" /> Section 03
                  </div>
                  <h2 className="text-2xl font-bold tracking-tight">B BOX AI AI USAGE & SAFETY POLICY</h2>
                </div>
                <div className="prose prose-slate dark:prose-invert max-w-none text-sm leading-relaxed space-y-3">
                  <p>
                    B BOX AI is designed to help users learn, create, research, communicate and work with AI. Users must not use B BOX AI to facilitate unlawful, harmful, fraudulent or abusive activity.
                  </p>
                  <p>Prohibited or restricted uses may include:</p>
                  <ul className="list-disc pl-5 space-y-1">
                    <li>Fraud and scams</li>
                    <li>Credential theft</li>
                    <li>Unauthorized system access</li>
                    <li>Malware creation or deployment</li>
                    <li>Privacy violations</li>
                    <li>Harassment and abuse</li>
                    <li>Circumvention of security systems</li>
                    <li>Illegal activity</li>
                    <li>Attempts to compromise B BOX AI or third-party services</li>
                  </ul>
                  <p>
                    B BOX AI may restrict or refuse certain requests where necessary to maintain safety, security or legal compliance. Safety systems may evolve over time.
                  </p>
                </div>
              </section>

              {/* 4. USER CONTENT POLICY */}
              <section
                ref={(el) => { sectionRefs.current.content = el; }}
                className={`space-y-6 pt-6 border-t border-slate-200/80 dark:border-slate-800 ${!filterMatches('user content copyright trademark permissions sensitive') ? 'hidden' : ''}`}
              >
                <div className="border-b pb-4 border-slate-200/80 dark:border-slate-800">
                  <div className="flex items-center gap-2 text-xs font-bold text-purple-500 uppercase tracking-widest mb-1">
                    <Upload className="w-4 h-4" /> Section 04
                  </div>
                  <h2 className="text-2xl font-bold tracking-tight">B BOX AI USER CONTENT POLICY</h2>
                </div>
                <div className="prose prose-slate dark:prose-invert max-w-none text-sm leading-relaxed space-y-3">
                  <p>
                    Users are responsible for the content they provide to B BOX AI. Users should ensure that submitted material does not unlawfully violate copyright, trademark rights, privacy rights, publicity rights, confidentiality obligations, or other applicable rights.
                  </p>
                  <p>
                    B BOX AI may process submitted content only as necessary to provide applicable services, subject to the Privacy Policy and technical implementation. Users should not submit sensitive information unless they understand how it will be processed.
                  </p>
                </div>
              </section>

              {/* 5. INTELLECTUAL PROPERTY */}
              <section
                ref={(el) => { sectionRefs.current.intellectual = el; }}
                className={`space-y-6 pt-6 border-t border-slate-200/80 dark:border-slate-800 ${!filterMatches('intellectual property trademarks branding logo software') ? 'hidden' : ''}`}
              >
                <div className="border-b pb-4 border-slate-200/80 dark:border-slate-800">
                  <div className="flex items-center gap-2 text-xs font-bold text-pink-500 uppercase tracking-widest mb-1">
                    <Copyright className="w-4 h-4" /> Section 05
                  </div>
                  <h2 className="text-2xl font-bold tracking-tight">B BOX AI INTELLECTUAL PROPERTY POLICY</h2>
                </div>
                <div className="prose prose-slate dark:prose-invert max-w-none text-sm leading-relaxed space-y-3">
                  <p>
                    The B BOX AI name, logo, interface, software, branding and original application materials may be protected by applicable intellectual-property laws. Users may not misuse B BOX AI trademarks, branding or proprietary software.
                  </p>
                  <p>
                    Third-party trademarks, logos and copyrighted materials remain the property of their respective owners. Users remain responsible for ensuring that their use of generated or uploaded content does not infringe applicable rights.
                  </p>
                </div>
              </section>

              {/* 6. THIRD-PARTY SERVICES */}
              <section
                ref={(el) => { sectionRefs.current.thirdparty = el; }}
                className={`space-y-6 pt-6 border-t border-slate-200/80 dark:border-slate-800 ${!filterMatches('third party services apis google cloud authentication') ? 'hidden' : ''}`}
              >
                <div className="border-b pb-4 border-slate-200/80 dark:border-slate-800">
                  <div className="flex items-center gap-2 text-xs font-bold text-sky-500 uppercase tracking-widest mb-1">
                    <Server className="w-4 h-4" /> Section 06
                  </div>
                  <h2 className="text-2xl font-bold tracking-tight">THIRD-PARTY SERVICES POLICY</h2>
                </div>
                <div className="prose prose-slate dark:prose-invert max-w-none text-sm leading-relaxed space-y-3">
                  <p>
                    B BOX AI integrates with external infrastructure providers: Google Cloud &amp; Gemini API services for conversational inference, grounding, image generation, and supported Gemini Interactions/Veo video generation endpoints; optional third-party video model provider adapters only where explicitly configured by server environment credentials; Firebase Authentication, Cloud Firestore, and Firebase Storage for optional signed-in account persistence; server-side FFmpeg/FFprobe processing for multi-clip video stitching; browser-based WebAssembly runtimes (such as Pyodide when network access permits) for Python execution; and client-side JSZip packaging for ZIP inspections and downloads.
                  </p>
                  <p>Third-party services have independent Terms, Privacy Policies, Availability limitations, and Quotas. B BOX AI does not control external provider availability.</p>
                </div>
              </section>

              {/* 7. API & USAGE LIMITS, SANDBOXED EXECUTION & EXPORTS */}
              <section
                ref={(el) => { sectionRefs.current.api = el; }}
                className={`space-y-6 pt-6 border-t border-slate-200/80 dark:border-slate-800 ${!filterMatches('api usage limits quotas sandbox code execution zip export ui glass classic') ? 'hidden' : ''}`}
              >
                <div className="border-b pb-4 border-slate-200/80 dark:border-slate-800">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#38bdf8] uppercase tracking-widest mb-1">
                    <Cpu className="w-4 h-4" /> Section 07
                  </div>
                  <h2 className="text-2xl font-bold tracking-tight">API LIMITS, CODE EXECUTION &amp; UI INTERFACE</h2>
                </div>
                <div className="prose prose-slate dark:prose-invert max-w-none text-sm leading-relaxed space-y-3">
                  <p>
                    <strong>Free Tier Model Routing, Media &amp; Video Studio Transparency:</strong> Conversational chat, Code Assistant, Research, Creative Writing, and the Video Studio AI Director operate on supported Free Tier Gemini models configured for the active project. Image generation and video generation capabilities depend strictly on live upstream API entitlements, configured provider keys, and quotas. When an API key lacks image or video quota (for example HTTP <code>429 RESOURCE_EXHAUSTED</code> with <code>limit: 0</code>, entitlement gating on Veo/Interactions, or unconfigured third-party provider credentials), B BOX AI displays honest availability badges (<code>FREE</code>, <code>FREE TIER</code>, <code>PAID</code>, <code>UNAVAILABLE</code>) and exact upstream errors rather than fabricating video outputs or silently switching to paid billing.
                  </p>
                  <p>
                    <strong>Video Studio Uploads, Sandboxing &amp; Multi-Clip Stitching:</strong> Files uploaded into Video Studio (images, reference frames, videos, audio tracks, scripts, PDFs, TXT, SVG, or HTML files up to 35MB) undergo server-side extension, MIME, and magic-byte validation. Scriptable SVG tags/handlers are sanitized, and uploaded HTML files are treated strictly as inert text/documents served with sandbox CSP headers and never executed as active scripts. Multi-clip video storyboards execute asynchronously (<code>Preparing</code> &rarr; <code>Queued</code> &rarr; <code>Generating</code> &rarr; <code>Processing</code>) and are stitched server-side via FFmpeg when all scene clips succeed, with Cloud Firestore or local project persistence depending on sign-in status.
                  </p>
                  <p>
                    <strong>Sandboxed Code Execution &amp; Uploads:</strong> Uploaded source files and ZIP project archives are parsed verbatim for inspection without automatic execution. Interactive web previews and code blocks in both General Assistant and Code Assistant run only through a unified sandbox engine when rendered for an assistant build or explicitly triggered via <strong>Run Code</strong> / <strong>Run</strong>. Web previews (HTML, CSS, multi-file bundles, React JSX/TSX, SVG) run inside strict sandboxed iframes (<code>allow-scripts allow-modals allow-forms</code> without <code>allow-same-origin</code>); JavaScript/TypeScript executes inside isolated Web Workers with timeout protection; SQL scripts run against an in-memory relational engine; and Python 3 uses browser WASM (Pyodide) when reachable. Native compiled or server-only runtimes (such as C, C++, Java, Rust, Go, PHP, C#, Kotlin, Swift, Dart, and POSIX shell) receive static syntax validation and local toolchain instructions without simulated output.
                  </p>
                  <p>
                    <strong>Local File &amp; ZIP Exports:</strong> Exporting single files, execution logs, or multi-file <code>.zip</code> project archives runs locally in your browser without modifying stored workspace history.
                  </p>
                  <p>
                    <strong>B-Box Interactive 3D Learning &amp; Local WebGL Rendering:</strong> When enabled in General Assistant or Research &amp; Analysis, interactive 3D simulations are prepared from structured Free Tier scene specifications and rendered locally inside your browser using Three.js WebGL. Adjusting sliders, push forces, orbital controls, camera views, or anatomical toggles computes physics and visual updates directly on your device with zero extra Gemini API or image-generation calls. Simplified anatomical, molecular, and planetary scale models are provided strictly for visual educational intuition rather than clinical, safety-critical engineering, or aerospace navigation use. Interactive 3D scene specifications stored inside saved chats follow the same local guest storage or Firestore persistence controls as regular messages.
                  </p>
                  <p>
                    <strong>Interface &amp; Performance Modes:</strong> You may switch between Liquid Glass UI and Classic UI at any time in Settings without resetting conversations or workspace files. Ambient gradient motion in Liquid Glass mode is scoped to the four primary assistant screens and pauses when overlays, Gallery, Video Studio, Settings, Policy modals, or full-screen previews are open, with dynamic foreground reflection animation currently paused for smooth performance.
                  </p>
                </div>
              </section>

              {/* 8. ACCOUNT & SECURITY */}
              <section
                ref={(el) => { sectionRefs.current.account = el; }}
                className={`space-y-6 pt-6 border-t border-slate-200/80 dark:border-slate-800 ${!filterMatches('account security authentication credentials compromise') ? 'hidden' : ''}`}
              >
                <div className="border-b pb-4 border-slate-200/80 dark:border-slate-800">
                  <div className="flex items-center gap-2 text-xs font-bold text-indigo-500 uppercase tracking-widest mb-1">
                    <Lock className="w-4 h-4" /> Section 08
                  </div>
                  <h2 className="text-2xl font-bold tracking-tight">ACCOUNT & SECURITY POLICY</h2>
                </div>
                <div className="prose prose-slate dark:prose-invert max-w-none text-sm leading-relaxed space-y-3">
                  <p>
                    You are responsible for maintaining the confidentiality of your credentials and account access. You agree to notify B BOX AI immediately upon suspecting any unauthorized access to your account.
                  </p>
                  <p>
                    B BOX AI implements industry-standard encryption, secure authentication tokens, and strict access controls to safeguard account data.
                  </p>
                </div>
              </section>

              {/* 9. SERVICE AVAILABILITY */}
              <section
                ref={(el) => { sectionRefs.current.availability = el; }}
                className={`space-y-6 pt-6 border-t border-slate-200/80 dark:border-slate-800 ${!filterMatches('service availability maintenance outages uptime') ? 'hidden' : ''}`}
              >
                <div className="border-b pb-4 border-slate-200/80 dark:border-slate-800">
                  <div className="flex items-center gap-2 text-xs font-bold text-teal-500 uppercase tracking-widest mb-1">
                    <Activity className="w-4 h-4" /> Section 09
                  </div>
                  <h2 className="text-2xl font-bold tracking-tight">SERVICE AVAILABILITY</h2>
                </div>
                <div className="prose prose-slate dark:prose-invert max-w-none text-sm leading-relaxed space-y-3">
                  <p>
                    While B BOX AI strives for maximum reliability and high uptime, continuous uninterrupted service cannot be guaranteed. Planned maintenance windows, security patches, or third-party outages may temporarily affect service availability.
                  </p>
                </div>
              </section>

              {/* 10. AI DISCLAIMER */}
              <section
                ref={(el) => { sectionRefs.current.disclaimer = el; }}
                className={`space-y-6 pt-6 border-t border-slate-200/80 dark:border-slate-800 ${!filterMatches('ai disclaimer inaccurate accuracy professional advice') ? 'hidden' : ''}`}
              >
                <div className="border-b pb-4 border-slate-200/80 dark:border-slate-800">
                  <div className="flex items-center gap-2 text-xs font-bold text-rose-500 uppercase tracking-widest mb-1">
                    <HelpCircle className="w-4 h-4" /> Section 10
                  </div>
                  <h2 className="text-2xl font-bold tracking-tight">IMPORTANT AI DISCLAIMER</h2>
                </div>
                <div className={`p-5 rounded-3xl border space-y-3 ${
                  theme === 'dark' ? 'bg-rose-950/20 border-rose-900/40 text-slate-200' : 'bg-rose-50/70 border-rose-100 text-slate-800'
                }`}>
                  <p className="font-semibold text-rose-600 dark:text-rose-400">
                    B BOX AI uses artificial intelligence and automated neural language models.
                  </p>
                  <p className="text-sm leading-relaxed">
                    AI-generated content may occasionally be inaccurate, incomplete, outdated, biased, or unsuitable for a particular purpose. Users should review important output before relying upon or distributing it. B BOX AI should not be treated as a replacement for qualified professional judgment.
                  </p>
                </div>
              </section>

              {/* 11. FUTURE PLANS & PAYMENTS */}
              <section
                ref={(el) => { sectionRefs.current.future = el; }}
                className={`space-y-6 pt-6 border-t border-slate-200/80 dark:border-slate-800 ${!filterMatches('future plans paid services subscription pricing billing') ? 'hidden' : ''}`}
              >
                <div className="border-b pb-4 border-slate-200/80 dark:border-slate-800">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-500 uppercase tracking-widest mb-1">
                    <CreditCard className="w-4 h-4" /> Section 11
                  </div>
                  <h2 className="text-2xl font-bold tracking-tight">FUTURE PLANS & PAID SERVICES</h2>
                </div>
                <div className="prose prose-slate dark:prose-invert max-w-none text-sm leading-relaxed space-y-3">
                  <p>
                    B BOX AI may introduce paid plans, premium features or additional subscription tiers in the future. However, any plan that has not officially launched should not be represented as currently available.
                  </p>
                  <p>
                    Before a paid service becomes available, applicable information such as pricing, billing, renewal terms, cancellation policies, refunds, and taxes will be communicated through official channels.
                  </p>
                </div>
              </section>

              {/* 12. POLICY UPDATES */}
              <section
                ref={(el) => { sectionRefs.current.updates = el; }}
                className={`space-y-6 pt-6 border-t border-slate-200/80 dark:border-slate-800 ${!filterMatches('policy updates revisions last updated notice') ? 'hidden' : ''}`}
              >
                <div className="border-b pb-4 border-slate-200/80 dark:border-slate-800">
                  <div className="flex items-center gap-2 text-xs font-bold text-cyan-500 uppercase tracking-widest mb-1">
                    <RefreshCw className="w-4 h-4" /> Section 12
                  </div>
                  <h2 className="text-2xl font-bold tracking-tight">POLICY UPDATES</h2>
                </div>
                <div className="prose prose-slate dark:prose-invert max-w-none text-sm leading-relaxed space-y-3">
                  <p>
                    <strong>Last Updated: December 4, 2026</strong>
                  </p>
                  <p>
                    B BOX AI may update these Terms and Policies from time to time to reflect new features, application upgrades, changes in data practices, third-party provider updates, or legal compliance.
                  </p>
                  <p>
                    <strong>Recent Change Summary (December 4, 2026):</strong> Added B-Box Video Generation Studio (accessible from the Sidebar Video menu item and the Gallery Image | Video switcher) featuring a dotted canvas project workspace, extensible multi-provider model catalog with live capability probing, safe universal asset uploads, FFmpeg multi-clip stitching, Firestore video project persistence, and repaired Free Tier image model routing &amp; Gallery handoff.
                  </p>
                  <p>
                    When material changes are made, B BOX AI will provide appropriate notice where required. The latest version will always display an updated Last Updated date. Users are encouraged to periodically review the Terms & Policies.
                  </p>
                </div>
              </section>

              {/* 13. CONTACT INFORMATION */}
              <section
                ref={(el) => { sectionRefs.current.contact = el; }}
                className={`space-y-6 pt-6 border-t border-slate-200/80 dark:border-slate-800 ${!filterMatches('contact support email privacy security') ? 'hidden' : ''}`}
              >
                <div className="border-b pb-4 border-slate-200/80 dark:border-slate-800">
                  <div className="flex items-center gap-2 text-xs font-bold text-blue-500 uppercase tracking-widest mb-1">
                    <Mail className="w-4 h-4" /> Section 13
                  </div>
                  <h2 className="text-2xl font-bold tracking-tight">CONTACT B BOX AI</h2>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className={`p-4 rounded-2xl border ${
                    isGlass ? 'glass-surface glass-card' : theme === 'dark' ? 'bg-[#0c0e14] border-slate-800' : 'bg-slate-50 border-slate-200'
                  }`}>
                    <div className="text-xs font-bold text-blue-500 uppercase tracking-wider mb-1">General Support</div>
                    <div className={`font-mono text-xs font-semibold truncate ${theme === 'dark' ? 'text-slate-100' : 'text-slate-800'}`}>
                      support@bbox.ai
                    </div>
                    <div className="text-[11px] opacity-60 mt-1">Product help &amp; account guidance</div>
                  </div>

                  <div className={`p-4 rounded-2xl border ${
                    isGlass ? 'glass-surface glass-card' : theme === 'dark' ? 'bg-[#0c0e14] border-slate-800' : 'bg-slate-50 border-slate-200'
                  }`}>
                    <div className="text-xs font-bold text-emerald-500 uppercase tracking-wider mb-1">Privacy Contact</div>
                    <div className={`font-mono text-xs font-semibold truncate ${theme === 'dark' ? 'text-slate-100' : 'text-slate-800'}`}>
                      privacy@bbox.ai
                    </div>
                    <div className="text-[11px] opacity-60 mt-1">Data rights &amp; deletion requests</div>
                  </div>

                  <div className={`p-4 rounded-2xl border ${
                    isGlass ? 'glass-surface glass-card' : theme === 'dark' ? 'bg-[#0c0e14] border-slate-800' : 'bg-slate-50 border-slate-200'
                  }`}>
                    <div className="text-xs font-bold text-amber-500 uppercase tracking-wider mb-1">Security Contact</div>
                    <div className={`font-mono text-xs font-semibold truncate ${theme === 'dark' ? 'text-slate-100' : 'text-slate-800'}`}>
                      security@bbox.ai
                    </div>
                    <div className="text-[11px] opacity-60 mt-1">Vulnerability &amp; abuse reports</div>
                  </div>
                </div>
              </section>

              {/* Scroll to Top Button */}
              {showScrollTop && (
                <button
                  onClick={scrollToTop}
                  className={`fixed bottom-8 right-8 sm:bottom-12 sm:right-12 p-3 rounded-full shadow-2xl border transition-all duration-300 z-10 active:scale-90 ${
                    isGlass
                      ? 'glass-btn-primary'
                      : theme === 'dark' ? 'bg-blue-600 text-white border-blue-500/50 shadow-blue-900/40' : 'bg-blue-600 text-white border-blue-600 shadow-blue-500/30'
                  }`}
                  title="Scroll to top"
                >
                  <ArrowUp className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>
        </motion.div>
      </motion.div>
      )}
    </AnimatePresence>
  );
};

export default TermsAndPolicies;
