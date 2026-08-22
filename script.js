const fs = require('fs');
const path = require('path');

const files = [
  'history/HistoryScreen.tsx',
  'home/HomeScreen.tsx',
  'incident/ReportIncidentScreen.tsx',
  'manifest/ManifestDetailScreen.tsx',
  'manifest/OrderDiscoveryScreen.tsx',
  'manifest/ProofOfDeliveryScreen.tsx',
  'manifest/StopDetailScreen.tsx',
  'profile/ProfileScreen.tsx',
];

const basePath = path.join(process.cwd(), 'src/screens');

files.forEach(file => {
  const filePath = path.join(basePath, file);
  if (!fs.existsSync(filePath)) return;
  
  let content = fs.readFileSync(filePath, 'utf8');
  
  if (!content.includes('react-native-safe-area-context')) {
    content = `import { SafeAreaView } from 'react-native-safe-area-context';\n` + content;
    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`Added import to ${file}`);
  }
});
