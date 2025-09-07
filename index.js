#!/usr/bin/env node

const { Command } = require('commander');
const fs = require('fs');
const path = require('path');
const translate = require('google-translate-api-browser').default;

const program = new Command();

// Supported languages
const SUPPORTED_LANGUAGES = ['fr', 'de'];
const DEFAULT_LANGUAGES = ['fr', 'de'];

// Validate if file exists and is JSON
function validateJsonFile(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`File not found: ${filePath}`);
  }

  const fileExtension = path.extname(filePath).toLowerCase();
  if (fileExtension !== '.json') {
    throw new Error('File must be a JSON file (.json)');
  }

  try {
    const fileContent = fs.readFileSync(filePath, 'utf8');
    const jsonData = JSON.parse(fileContent);
    return jsonData;
  } catch (error) {
    throw new Error('Invalid JSON format: ' + error.message);
  }
}

// Check if a value is translatable (string)
function isTranslatable(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

// Recursively traverse and translate JSON
async function translateJson(obj, targetLang, progressCallback = null) {
  const result = Array.isArray(obj) ? [] : {};
  
  const entries = Array.isArray(obj) 
    ? obj.map((value, index) => [index, value])
    : Object.entries(obj);
  
  let processedCount = 0;
  const totalCount = entries.length;

  for (const [key, value] of entries) {
    if (isTranslatable(value)) {
      try {
        const translation = await translate(value, { to: targetLang });
        result[key] = translation.text;
      } catch (error) {
        console.warn(`Translation failed for "${value}":`, error.message);
        result[key] = value; // Keep original if translation fails
      }
    } else if (typeof value === 'object' && value !== null) {
      result[key] = await translateJson(value, targetLang, progressCallback);
    } else {
      result[key] = value;
    }
    
    processedCount++;
    if (progressCallback) {
      progressCallback(processedCount, totalCount);
    }
  }
  
  return result;
}

// Save translated JSON to file
function saveTranslatedJson(originalPath, translatedData, language) {
  const dir = path.dirname(originalPath);
  const baseName = path.basename(originalPath, '.json');
  const newFileName = `${baseName}.${language}.json`;
  const outputPath = path.join(dir, newFileName);
  
  fs.writeFileSync(outputPath, JSON.stringify(translatedData, null, 2));
  console.log(`✓ Translated JSON saved to: ${outputPath}`);
  return outputPath;
}

// Main translation function
async function translateFile(filePath, languages) {
  try {
    console.log('Validating JSON file...');
    const jsonData = validateJsonFile(filePath);
    console.log('✓ File validation successful');
    
    const targetLanguages = languages.includes('--all') 
      ? DEFAULT_LANGUAGES 
      : languages.filter(lang => SUPPORTED_LANGUAGES.includes(lang));
    
    if (targetLanguages.length === 0) {
      targetLanguages.push(...DEFAULT_LANGUAGES);
    }
    
    console.log(`Translating to languages: ${targetLanguages.join(', ')}`);
    
    for (const lang of targetLanguages) {
      console.log(`\nTranslating to ${lang.toUpperCase()}...`);
      
      const progressCallback = (processed, total) => {
        const percent = Math.round((processed / total) * 100);
        process.stdout.write(`\rProgress: ${percent}% (${processed}/${total})`);
      };
      
      const translatedJson = await translateJson(jsonData, lang, progressCallback);
      console.log('\nTranslation completed!');
      
      saveTranslatedJson(filePath, translatedJson, lang);
    }
    
    console.log('\n✅ All translations completed successfully!');
    
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

// CLI Setup
program
  .name('json-translator')
  .description('CLI tool to translate JSON files')
  .version('1.0.0')
  .argument('<file-path>', 'Path to the JSON file to translate')
  .option('-l, --languages <langs...>', 'Languages to translate to (fr, de) or --all')
  .action((filePath, options) => {
    const languages = options.languages || ['--all'];
    translateFile(filePath, languages);
  });

program.parse();