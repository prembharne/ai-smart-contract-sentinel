# HomePage Styles - Modular Structure

## 📁 File Organization

The HomePage styles have been separated into modular CSS files for better organization and maintainability.

### Structure

```
src/pages/
├── HomePage.jsx (imports modular CSS)
├── HomePage.css (legacy - can be removed)
└── styles/
    ├── BaseLayout.css      # Page container & gradient overlay
    ├── HeroSection.css     # Hero section with Spline background
    ├── Buttons.css         # Primary & secondary CTA buttons
    ├── AgentSection.css    # Section 2 - Autonomous Agent
    ├── SectionThree.css    # Section 3 - Full Spline viewer
    ├── StormSection.css    # Section 4 - Maps the Storm (Parallax)
    └── SectionFive.css     # Section 5 - Full Spline viewer
```

## 📝 CSS File Descriptions

### 1. **BaseLayout.css**
- Main page container
- Fixed gradient overlay
- Base layout structure

### 2. **HeroSection.css**
- Hero section layout
- Spline 3D background positioning
- Typography (title, subtitle, labels)
- FlipWords styling
- Content wrapper

### 3. **Buttons.css**
- Primary button (gradient with glow)
- Secondary button (outlined style)
- Hover effects and transitions

### 4. **AgentSection.css**
- Section 2 layout (two-column grid)
- Autonomous Agent content
- Feature blocks (DETECT, ACT, HEAL)
- Robot Spline viewer container
- Responsive adjustments

### 5. **SectionThree.css**
- Full-screen Spline viewer
- Simple background section

### 6. **StormSection.css**
- Section 4 with parallax effect
- Fixed Spline background
- Scrolling content overlay
- Maritime-themed cards (LOOKOUT, ANCHOR, LIGHTHOUSE)
- Glassmorphic container with backdrop blur
- Responsive typography and spacing

### 7. **SectionFive.css**
- Full-screen Spline viewer
- Final section styling

## 🎯 Benefits of Modular Structure

✅ **Better Organization** - Each section has its own file
✅ **Easier Maintenance** - Find and edit specific section styles quickly
✅ **Improved Readability** - Smaller, focused files
✅ **Reusability** - Import only what you need
✅ **Team Collaboration** - Multiple developers can work on different sections
✅ **Debugging** - Isolate styling issues to specific files

## 🔧 Usage

The HomePage.jsx now imports all modular CSS files directly:

```jsx
import "./styles/BaseLayout.css";
import "./styles/HeroSection.css";
import "./styles/Buttons.css";
import "./styles/AgentSection.css";
import "./styles/SectionThree.css";
import "./styles/StormSection.css";
import "./styles/SectionFive.css";
```

## 📌 Notes

- The old `HomePage.css` file can be safely removed
- Each CSS file is self-contained with comments
- Media queries are included within each module
- All styles follow the same naming convention for consistency
