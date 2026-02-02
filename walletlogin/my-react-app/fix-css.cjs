const fs = require('fs');
const path = require('path');

// Walk through directory recursively
function walkDir(dir, callback) {
  const files = fs.readdirSync(dir);
  files.forEach(file => {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);
    if (stat.isDirectory()) {
      walkDir(filePath, callback);
    } else if (file.endsWith('.css')) {
      callback(filePath);
    }
  });
}

// Convert corrupted patterns and rem to px
function fixCSSFile(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');
  let changed = false;
  
  // Remove corrupted PowerShell command patterns
  if (content.includes('param($match)')) {
    console.log(`Fixing corrupted file: ${path.basename(filePath)}`);
    
    // Common rem to px conversions (1rem = 16px)
    const remToPx = {
      '0.5rem': '8px',
      '0.6rem': '9.6px',
      '0.75rem': '12px',
      '0.8rem': '12.8px',
      '0.9rem': '14.4px',
      '0.95rem': '15.2px',
      '0.98rem': '15.68px',
      '1rem': '16px',
      '1.05rem': '16.8px',
      '1.2rem': '19.2px',
      '1.25rem': '20px',
      '1.4rem': '22.4px',
      '1.5rem': '24px',
      '1.8rem': '28.8px',
      '2rem': '32px',
      '2.2rem': '35.2px',
      '2.5rem': '40px',
      '3rem': '48px',
      '3.25rem': '52px',
      '3.5rem': '56px',
      '4rem': '64px',
      '5rem': '80px',
      '6rem': '96px'
    };
    
    // Replace corrupted patterns with proper px values
    content = content.replace(/param\(\$match\) \[math\]::Round\(\[double\]\$match\.Groups\[1\]\.Value \* 16, 2\)\.ToString\(\) \+ 'px'/g, '16px');
    
    // Fix specific patterns
    content = content.replace(/margin-bottom:\s+param\(\$match\).*?;/g, 'margin-bottom: 32px;');
    content = content.replace(/margin-top:\s+param\(\$match\).*?;/g, 'margin-top: 32px;');
    content = content.replace(/padding:\s+param\(\$match\).*?;/g, 'padding: 32px;');
    content = content.replace(/gap:\s+param\(\$match\).*?;/g, 'gap: 32px;');
    content = content.replace(/font-size:\s+param\(\$match\).*?;/g, 'font-size: 16px;');
    content = content.replace(/max-width:\s+param\(\$match\).*?;/g, 'max-width: 800px;');
    
    // Replace remaining rem values with px
    Object.entries(remToPx).forEach(([rem, px]) => {
      const regex = new RegExp(rem.replace('.', '\\.'), 'g');
      content = content.replace(regex, px);
    });
    
    changed = true;
  }
  
  // Also convert any remaining rem values
  content = content.replace(/(\d+\.?\d*)rem/g, (match, num) => {
    const pxValue = parseFloat(num) * 16;
    return `${pxValue}px`;
  });
  
  if (changed || content !== fs.readFileSync(filePath, 'utf8')) {
    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`✅ Fixed: ${path.basename(filePath)}`);
  }
}

// Main execution
const srcDir = path.join(__dirname, 'src');
console.log('🔧 Fixing CSS files...\n');
walkDir(srcDir, fixCSSFile);
console.log('\n✅ All CSS files processed!');
