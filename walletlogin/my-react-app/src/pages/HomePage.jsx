import React from "react";
import { motion } from "motion/react";
import NavbarDemo from "../components/NavbarDemo";
import { cn } from "../lib/utils";
import { TextGenerateEffect } from "../components/ui/text-generate-effect";
// Modular CSS imports
import "./styles/BaseLayout.css";
import "./styles/HeroSection.css";
import "./styles/Buttons.css";
import "./styles/AgentSection.css";
import "./styles/SectionThree.css";
import "./styles/StormSection.css";
import "./styles/SectionFive.css";

const navItems = [
  { name: "Home", link: "#home" },
  { name: "About", link: "#about" },
  { name: "Features", link: "#features" },
  { name: "Architecture", link: "#architecture" },
  { name: "Tech", link: "#tech" },
  { name: "Roadmap", link: "#roadmap" },
  { name: "GitHub", link: "https://github.com" },
  { name: "Docs", link: "#docs"},
].map((item) => ({
  ...item,
  icon: <span className="h-1.5 w-1.5 rounded-full bg-cyan-300" />,
}));

const featureCards = [
  {
    title: "AI-Powered Detection",
    description:
      "Identifies abnormal blockchain behavior in milliseconds to flag threats before they escalate.",
    icon: "🧠",
  },
  {
    title: "Automated Defense",
    description:
      "Autonomously pauses vulnerable contracts, stopping malicious flows before damage occurs.",
    icon: "🛡️",
  },
  {
    title: "AI Bug Analysis",
    description:
      "Applies advanced LLM reasoning to suggest precise fixes directly inside your workflow.",
    icon: "🔬",
  },
  {
    title: "Visual Dashboard",
    description:
      "Command center with real-time alerts, contract status, and analytics at your fingertips.",
    icon: "📊",
  },
];

const techStack = [
  {
    name: "Solidity + Hardhat",
    description: "Smart contract backbone and testing harness.",
    icon: "⚡",
  },
  { name: "FastAPI + Python", description: "High-speed AI detection engine.", icon: "🐍" },
  { name: "LangChain + GPT", description: "Automated vulnerability analysis.", icon: "🤖" },
  { name: "n8n", description: "Security orchestration automation.", icon: "🔗" },
  { name: "React.js", description: "Interactive web dashboard experience.", icon: "⚛️" },
  { name: "wagmi", description: "Wallet connectivity and Web3 hooks.", icon: "🔌" },
  { name: "ethers.js", description: "Contract interactions and monitoring.", icon: "💎" },
];

const roadmapItems = [
  "Advanced AI models (LSTMs for sequential attack detection)",
  "Multi-chain support across major L1s and L2s",
  "On-chain oracles for decentralized security validation",
  "Automated patch testing pipeline with smart rollbacks",
];

const roadmapFeatures = [
  {
    number: "1",
    title: "Advanced AI Models",
    content: "Transitioning from reactive to predictive security. Our next-generation LSTMs will analyze transaction sequences to identify sophisticated, multi-stage attacks before they can execute, learning from the entire blockchain's history.",
    icon: "🧠",
  },
  {
    number: "2",
    title: "Multi-Chain Support",
    content: "Security shouldn't be siloed. We are expanding Guardian Angel's autonomous shield to protect assets across major L1s and EVM-compatible L2s, creating a unified defense network for the entire Web3 ecosystem.",
    icon: "⛓️",
  },
  {
    number: "3",
    title: "On-Chain Oracles",
    content: "For ultimate trust and decentralization, we will move key security validations on-chain. A decentralized network of oracles will vote on threat levels, removing any single point of failure and making the system truly unstoppable.",
    icon: "🌐",
  },
  {
    number: "4",
    title: "Automated Patching & Rollbacks",
    content: "Closing the loop to create true self-healing infrastructure. The system will not only suggest patches but also automatically test them in a forked environment and apply them with smart rollback capabilities if any issues are detected.",
    icon: "⚙️",
  },
];

const heroWords = ["Detect.", "Defend.", "Heal."];

const handleButtonClick = () =>
  new Promise((resolve) => {
    setTimeout(resolve, 1200);
  });

function StickyRoadmapSection() {
  // Local state and refs to drive scroll-linked highlights
  const [activeChain, setActiveChain] = React.useState(1);
  const roadmapRef = React.useRef(null);
  const rightColRef = React.useRef(null);

  React.useEffect(() => {
    const rightCol = rightColRef.current;
    if (!rightCol) return;

    const blocks = Array.from(rightCol.querySelectorAll('[data-step]'));
    if (!blocks.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const step = Number(entry.target.getAttribute('data-step')) || 1;
            setActiveChain(step);
          }
        });
      },
      {
        root: null,
        threshold: 0.5,
        rootMargin: '-15% 0px -15% 0px',
      }
    );

    blocks.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  return (
    <section
      id="roadmap"
      ref={roadmapRef}
      className="spline-section-three sticky-roadmap"
      data-chain={activeChain}
    >
      <div className="roadmap-layout">
        {/* Left: Sticky 3D Chain */}
        <div className="roadmap-left">
          <div className="chain-frame">
            {/* Tip: swap the URL below with your Chain Spline scene if available */}
            <spline-viewer url="https://prod.spline.design/IWC3RHqV5pvmgIS5/scene.splinecode"></spline-viewer>
            {/* Glow overlays for link highlighting (1-4) */}
            <div className="link-glow link-1" aria-hidden="true"></div>
            <div className="link-glow link-2" aria-hidden="true"></div>
            <div className="link-glow link-3" aria-hidden="true"></div>
            <div className="link-glow link-4" aria-hidden="true"></div>
          </div>
        </div>

        {/* Right: Scrolling content */}
        <div className="roadmap-right" ref={rightColRef}>
          <h2 className="roadmap-title">The Future of Autonomous Security</h2>
          <p className="roadmap-subtitle">
            Our roadmap to a fully self-healing Web3 infrastructure.
          </p>

          <div className="roadmap-steps">
            {/* Block 1: Predictive AI */}
            <motion.div
              className="roadmap-block"
              data-step={1}
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: false, amount: 0.5 }}
              transition={{ duration: 0.6, ease: 'easeOut' }}
            >
              <span className="roadmap-badge">PREDICTIVE AI</span>
              <h3 className="roadmap-block-title">Phase 1:From reaction to anticipation</h3>
              <p className="roadmap-block-desc">
                Guardian Angel evolves beyond alerts.
                Advanced sequence-aware models analyze transaction flows to recognize coordinated,
                 multi-step attacks before they execute — stopping exploits at their earliest signal.
              </p>
            </motion.div>

            {/* Block 2: Multi-chain */}
            <motion.div
              className="roadmap-block"
              data-step={2}
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: false, amount: 0.5 }}
              transition={{ duration: 0.6, ease: 'easeOut', delay: 0.05 }}
            >
              <span className="roadmap-badge">MULTI-CHAIN EXPANSION</span>
              <h3 className="roadmap-block-title">Phase 2: Unified Defense Network</h3>
              <p className="roadmap-block-desc">
                Security shouldn't be siloed. We are expanding Guardian Angel to all major L1s and L2s,
                creating a single, unified security layer for the entire Web3 ecosystem.
              </p>
            </motion.div>

            {/* Block 3: Decentralized trust */}
            <motion.div
              className="roadmap-block"
              data-step={3}
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: false, amount: 0.5 }}
              transition={{ duration: 0.6, ease: 'easeOut', delay: 0.05 }}
            >
              <span className="roadmap-badge">Trust-Minimized Validation</span>
              <h3 className="roadmap-block-title">Phase 3: Defense without blind trust</h3>
              <p className="roadmap-block-desc">
               Threat decisions are validated through deterministic rules and verifiable signals.
The system prioritizes explainability, reproducibility, and on-chain transparency to eliminate silent failures.
              </p>
            </motion.div>

            {/* Block 4: Self-healing */}
            <motion.div
              className="roadmap-block"
              data-step={4}
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: false, amount: 0.5 }}
              transition={{ duration: 0.6, ease: 'easeOut', delay: 0.05 }}
            >
              <span className="roadmap-badge">SELF-HEALING</span>
              <h3 className="roadmap-block-title">Phase 4: Fully Automated Patching</h3>
              <p className="roadmap-block-desc">
                The final loop. The AI will not only <em>suggest</em> a patch but will automatically test it in a forked
                environment and deploy the fix, creating the first true self-healing protocol.
              </p>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function HomePage() {
  return (
    <div className="page-container">
      {/* Navbar */}
      <NavbarDemo />
      
      {/* Gradient overlay */}
      <div className="gradient-overlay" />

      {/* Hero Section (streamlined — removed decorative UI components) */}
      <section id="home" className="hero-section">
        {/* Spline 3D Background */}
        <div className="spline-background">
          <spline-viewer url="https://prod.spline.design/mU1CtHhqWHqUoDXT/scene.splinecode"></spline-viewer>
        </div>

        <div className="hero-effect-wrapper">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1, ease: "easeOut" }}
            className="hero-content"
          >
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.2, duration: 0.8 }}
              className="hero-label"
            >
              Guardian Angel
            </motion.p>
            <motion.h1
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.4, duration: 0.8 }}
              className="hero-title"
            >
              The AI Sentinel for Smart Contracts
            </motion.h1>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.6, duration: 0.8 }}
              className="hero-subtitle"
            >
              <span className="hero-subtitle-text">Real-time protection for your blockchain assets.</span>
              <div className="hero-flip-words">
                <span className="flip-words-text">{heroWords.join(" ")}</span>
              </div>
            </motion.div>
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.8, duration: 0.8 }}
              className="hero-description"
            >
              Detect threats, defend autonomously, and heal your smart contracts without leaving
              the command center.
            </motion.p>
          </motion.div>
        </div>
      </section>

      {/* Second Section - Autonomous Security Agent */}
      <section id="about" className="spline-section-two">
        <div className="agent-layout">
          {/* Left Side - Content */}
          <div className="agent-content">
            {/* Section Title */}
            <motion.h2
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.8, ease: "easeOut" }}
              className="agent-title"
            >
              Meet Your Autonomous Security Agent
            </motion.h2>

            {/* Section Subtitle */}
            <motion.p
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.8, delay: 0.2, ease: "easeOut" }}
              className="agent-subtitle"
            >
              Guardian Angel is an AI-powered system that watches, acts, and heals your smart contracts 24/7.
            </motion.p>

            {/* Feature Blocks */}
            <div className="feature-blocks">
              {/* Block 1: DETECT */}
              <motion.div
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ duration: 0.6, delay: 0.4, ease: "easeOut" }}
                className="feature-block"
              >
                <div className="feature-badge">DETECT</div>
                <h3 className="feature-title">Real-time Threat Detection</h3>
                <p className="feature-desc">
                  Our AI agent continuously monitors on-chain activity, identifying suspicious transactions and attack patterns in milliseconds.
                </p>
              </motion.div>

              {/* Block 2: ACT */}
              <motion.div
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ duration: 0.6, delay: 0.6, ease: "easeOut" }}
                className="feature-block"
              >
                <div className="feature-badge">ACT</div>
                <h3 className="feature-title">Autonomous Defense</h3>
                <p className="feature-desc">
                  Upon detecting a credible threat, the agent instantly calls the 'pause' function, stopping the exploit before assets are lost.
                </p>
              </motion.div>

              {/* Block 3: HEAL */}
              <motion.div
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ duration: 0.6, delay: 0.8, ease: "easeOut" }}
                className="feature-block"
              >
                <div className="feature-badge">HEAL</div>
                <h3 className="feature-title">AI-Powered Analysis</h3>
                <p className="feature-desc">
                  Post-pause, the system uses an LLM to analyze the vulnerability and provide a detailed report and a suggested code patch.
                </p>
              </motion.div>
            </div>
          </div>

          {/* Right Side - 3D Robot Spline */}
          <div className="agent-robot">
            <spline-viewer url="https://prod.spline.design/NtGPgJcLWzBDKrom/scene.splinecode"></spline-viewer>
          </div>
        </div>
      </section>

      {/* Third Section - Sticky Roadmap (Two-Column) */}
      <StickyRoadmapSection />

      {/* Fourth Section - 3D Boat Scene with Cinematic Overlay */}
<section id="features" className="relative min-h-screen overflow-hidden">
  {/* 3D Boat Template - Fully Interactive */}
  <div className="absolute inset-0 w-full h-full z-0">
    <spline-viewer url="https://prod.spline.design/Hn49g3M0Cm2efHIV/scene.splinecode"></spline-viewer>
  </div>

  {/* Cinematic Text Overlay - No Pointer Events on Container */}
  <div className="absolute inset-0 flex flex-col lg:flex-row justify-between items-center px-8 md:px-16 py-16 text-white pointer-events-none z-10">
    
    {/* Left Side - Main Headline */}
    <motion.div 
      className="max-w-lg pointer-events-auto space-y-6 mb-12 lg:mb-0"
      initial={{ opacity: 0, x: -60, y: 20 }}
      whileInView={{ opacity: 1, x: 0, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 1.2, ease: "easeOut" }}
    >
      <div className="group cursor-default">
        <TextGenerateEffect
          words="Every Wave Carries a Signal."
          className="text-4xl md:text-5xl lg:text-6xl font-bold leading-tight text-white group-hover:text-cyan-400 group-hover:drop-shadow-[0_0_12px_#00ffff] transition-all duration-500"
          duration={0.5}
        />
      </div>
      
      <motion.p 
        className="text-lg md:text-xl text-gray-300 leading-relaxed hover:text-gray-100 transition-colors duration-300"
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.8, delay: 1 }}
      >
        Guardian Angel listens to the blockchain sea — detecting the ripples before they become storms.
      </motion.p>
    </motion.div>

    {/* Right Side - Stacked Phrases with Text Generation */}
    <motion.div 
      className="max-w-lg pointer-events-auto space-y-6 text-left lg:text-right"
      initial={{ opacity: 0, x: 60, y: 20 }}
      whileInView={{ opacity: 1, x: 0, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 1.2, ease: "easeOut", delay: 0.3 }}
    >
      {/* Phrase 1 */}
      <motion.div
        className="group cursor-default"
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        transition={{ delay: 1.5, duration: 0.8 }}
      >
        <TextGenerateEffect
          words="AI that never sleeps."
          className="text-xl md:text-2xl font-semibold tracking-wide text-cyan-400 group-hover:text-cyan-300 group-hover:drop-shadow-[0_0_8px_#00ffff] transition-all duration-500"
          duration={0.4}
        />
      </motion.div>

      {/* Phrase 2 */}
      <motion.div
        className="group cursor-default"
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        transition={{ delay: 2, duration: 0.8 }}
      >
        <TextGenerateEffect
          words="Autonomous. Adaptive. Alive."
          className="text-xl md:text-2xl font-semibold tracking-wide text-purple-400 group-hover:text-purple-300 group-hover:drop-shadow-[0_0_8px_#a855f7] transition-all duration-500"
          duration={0.4}
        />
      </motion.div>

      {/* Phrase 3 */}
      <motion.div
        className="group cursor-default"
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        transition={{ delay: 2.5, duration: 0.8 }}
      >
        <TextGenerateEffect
          words="Protecting the unseen."
          className="text-xl md:text-2xl font-semibold tracking-wide text-blue-400 group-hover:text-blue-300 group-hover:drop-shadow-[0_0_8px_#60a5fa] transition-all duration-500"
          duration={0.4}
        />
      </motion.div>

      {/* Phrase 4 */}
      <motion.div
        className="group cursor-default"
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        transition={{ delay: 3, duration: 0.8 }}
      >
        <TextGenerateEffect
          words="Before chaos reaches the shore."
          className="text-xl md:text-2xl font-semibold tracking-wide text-emerald-400 group-hover:text-emerald-300 group-hover:drop-shadow-[0_0_8px_#34d399] transition-all duration-500"
          duration={0.4}
        />
      </motion.div>
    </motion.div>

  </div>

  {/* Bottom Center Caption */}
  <motion.div 
    className="absolute bottom-12 left-1/2 transform -translate-x-1/2 pointer-events-none z-10"
    initial={{ opacity: 0, y: 20 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true }}
    transition={{ delay: 3.5, duration: 1 }}
  >
    <p className="text-sm md:text-base text-cyan-400/60 text-center tracking-wider font-light">
      A calm sea today. A safer Web3 tomorrow.
    </p>
  </motion.div>
</section>

     {/* Fifth Section - Under the Hood */}
<section id="technology" className="relative min-h-screen overflow-hidden bg-black">
  
  {/* 3D Spline Cube Cluster - Fully Interactive */}
  <div className="absolute inset-0 w-full h-full z-0">
    <spline-viewer url="https://prod.spline.design/tG2PKXQ7xZBLW6Zs/scene.splinecode?v=2"></spline-viewer>
  </div>

  {/* Cinematic Text Overlay - No Pointer Events on Container */}
  <div className="absolute inset-0 flex flex-col md:flex-row justify-between items-start md:items-center px-8 md:px-16 lg:px-20 py-16 md:py-20 text-white pointer-events-none z-10">
    
    {/* Left Side - Section Title & Subtitle */}
    <motion.div 
      className="max-w-md pointer-events-auto mb-12 md:mb-0 text-center md:text-left self-start md:self-center"
      initial={{ opacity: 0, x: -60, y: 20 }}
      whileInView={{ opacity: 1, x: 0, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 1.2, ease: "easeOut" }}
    >
      <div className="group cursor-default">
        <TextGenerateEffect
          words="Under the Hood: The Engine of Protection"
          className="text-2xl md:text-3xl lg:text-4xl font-bold tracking-wide text-cyan-300 group-hover:text-cyan-400 group-hover:drop-shadow-[0_0_12px_#00ffff] transition-all duration-500"
          duration={0.8}
        />
      </div>
      
      <motion.p 
        className="text-base md:text-lg text-gray-300 mt-6 leading-relaxed hover:text-gray-100 transition-colors duration-300"
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.8, delay: 2 }}
      >
        The powerful, orchestrated tooling that makes autonomous security possible.
      </motion.p>
    </motion.div>

    {/* Right Side - Stacked Feature Blocks with Text Generation */}
    <motion.div 
      className="flex flex-col space-y-5 max-w-lg pointer-events-auto text-left md:text-right self-end md:self-start md:mt-8"
      initial={{ opacity: 0, x: 60, y: 20 }}
      whileInView={{ opacity: 1, x: 0, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 1.2, ease: "easeOut", delay: 0.3 }}
    >
      {/* Feature 1 - The Detector */}
      <motion.div
        className="group cursor-default space-y-2"
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ delay: 2.5, duration: 0.8 }}
      >
        <TextGenerateEffect
          words="🧠 The Detector — AI Detection Engine"
          className="text-lg md:text-xl font-semibold tracking-wide text-cyan-400 group-hover:text-cyan-300 group-hover:drop-shadow-[0_0_8px_#00ffff] transition-all duration-500"
          duration={0.8}
        />
        <p className="text-sm md:text-base text-gray-400 group-hover:text-gray-300 transition-colors duration-300">
          A high-speed FastAPI server running an Isolation Forest model to score every transaction in real time.
        </p>
      </motion.div>

      {/* Feature 2 - The Shield */}
      <motion.div
        className="group cursor-default space-y-2"
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ delay: 3.2, duration: 0.8 }}
      >
        <TextGenerateEffect
          words="🛡️ The Shield — Pausable Smart Contracts"
          className="text-lg md:text-xl font-semibold tracking-wide text-purple-400 group-hover:text-purple-300 group-hover:drop-shadow-[0_0_8px_#a855f7] transition-all duration-500"
          duration={0.8}
        />
        <p className="text-sm md:text-base text-gray-400 group-hover:text-gray-300 transition-colors duration-300">
          Upgradeable Solidity contracts with an instant AI-triggered pause mechanism.
        </p>
      </motion.div>

      {/* Feature 3 - The Brain */}
      <motion.div
        className="group cursor-default space-y-2"
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ delay: 3.9, duration: 0.8 }}
      >
        <TextGenerateEffect
          words="🔗 The Brain — Intelligent Orchestration"
          className="text-lg md:text-xl font-semibold tracking-wide text-blue-400 group-hover:text-blue-300 group-hover:drop-shadow-[0_0_8px_#60a5fa] transition-all duration-500"
          duration={0.8}
        />
        <p className="text-sm md:text-base text-gray-400 group-hover:text-gray-300 transition-colors duration-300">
          A reasoning layer powered by large language models analyzes exploit patterns, interprets smart contract logic, and produces human-readable vulnerability explanations and repair strategies.
        </p>
      </motion.div>

      {/* Feature 4 - The Cockpit */}
      <motion.div
        className="group cursor-default space-y-2"
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ delay: 4.6, duration: 0.8 }}
      >
        <TextGenerateEffect
          words="⚙️ The Cockpit — Real-time Data Layer"
          className="text-lg md:text-xl font-semibold tracking-wide text-orange-400 group-hover:text-orange-300 group-hover:drop-shadow-[0_0_8px_#fb923c] transition-all duration-500"
          duration={0.8}
        />
        <p className="text-sm md:text-base text-gray-400 group-hover:text-gray-300 transition-colors duration-300">
         A real-time dashboard built on modern Web3 tooling gives operators full visibility into contract state, detected threats, AI decisions, and recovery readiness — all in one command center.
        </p>
      </motion.div>
    </motion.div>

  </div>

  {/* Bottom Center Caption */}
  <motion.div 
    className="absolute bottom-12 left-1/2 transform -translate-x-1/2 pointer-events-none z-10"
    initial={{ opacity: 0, y: 20 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true }}
    transition={{ delay: 5.3, duration: 1 }}
  >
    <p className="text-sm md:text-base text-center tracking-wider font-light" style={{ color: '#b2ebf2', opacity: 0.7 }}>
      Powered by AI, orchestrated for Web3 security.
    </p>
  </motion.div>
</section>

    </div>
  );
}


