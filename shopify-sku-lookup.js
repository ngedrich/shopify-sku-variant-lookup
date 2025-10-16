#!/usr/bin/env node

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');
const createCsvWriter = require('csv-writer').createObjectCsvWriter;
const axios = require('axios');

// Configuration from environment variables
const CONFIG = {
    shopifyDomain: process.env.SHOPIFY_STORE_DOMAIN,
    accessToken: process.env.SHOPIFY_ACCESS_TOKEN,
    rateLimit: parseInt(process.env.SHOPIFY_RATE_LIMIT) || 2, // requests per second
    batchSize: parseInt(process.env.BATCH_SIZE) || 50
};

// Validate configuration
function validateConfig() {
    if (!CONFIG.shopifyDomain) {
        console.error('❌ Error: SHOPIFY_STORE_DOMAIN environment variable is required');
        process.exit(1);
    }
    
    if (!CONFIG.accessToken) {
        console.error('❌ Error: SHOPIFY_ACCESS_TOKEN environment variable is required');
        process.exit(1);
    }
    
    console.log(`✅ Configuration loaded for store: ${CONFIG.shopifyDomain}`);
}

// Rate limiting utility
class RateLimiter {
    constructor(requestsPerSecond = 2) {
        this.interval = 1000 / requestsPerSecond;
        this.lastRequest = 0;
    }
    
    async wait() {
        const now = Date.now();
        const timeSinceLastRequest = now - this.lastRequest;
        
        if (timeSinceLastRequest < this.interval) {
            const waitTime = this.interval - timeSinceLastRequest;
            await new Promise(resolve => setTimeout(resolve, waitTime));
        }
        
        this.lastRequest = Date.now();
    }
}

// Shopify API client
class ShopifyClient {
    constructor() {
        this.baseURL = `https://${CONFIG.shopifyDomain}/admin/api/2023-10/graphql.json`;
        this.rateLimiter = new RateLimiter(CONFIG.rateLimit);
        this.headers = {
            'Content-Type': 'application/json',
            'X-Shopify-Access-Token': CONFIG.accessToken
        };
    }
    
    async query(query, variables = {}) {
        await this.rateLimiter.wait();
        
        try {
            const response = await axios.post(this.baseURL, {
                query,
                variables
            }, { headers: this.headers });
            
            if (response.data.errors) {
                throw new Error(`GraphQL errors: ${JSON.stringify(response.data.errors)}`);
            }
            
            return response.data;
        } catch (error) {
            if (error.response?.status === 429) {
                console.log('⏳ Rate limited, waiting...');
                await new Promise(resolve => setTimeout(resolve, 2000));
                return this.query(query, variables);
            }
            throw error;
        }
    }
    
    async findVariantsBySKUs(skus) {
        const skuQuery = skus.map(sku => `sku:${sku}`).join(' OR ');
        
        const query = `
            query findVariantsBySKUs($query: String!) {
                productVariants(first: 250, query: $query) {
                    edges {
                        node {
                            id
                            sku
                            product {
                                title
                            }
                        }
                    }
                    pageInfo {
                        hasNextPage
                        endCursor
                    }
                }
            }
        `;
        
        const variables = { query: skuQuery };
        const response = await this.query(query, variables);
        
        return response.data.productVariants.edges.map(edge => ({
            sku: edge.node.sku,
            variantId: edge.node.id.replace('gid://shopify/ProductVariant/', ''),
            productTitle: edge.node.product.title
        }));
    }
}

// CSV processing functions
function readCSVFile(inputFile) {
    return new Promise((resolve, reject) => {
        const skus = [];
        
        if (!fs.existsSync(inputFile)) {
            reject(new Error(`Input file not found: ${inputFile}`));
            return;
        }
        
        fs.createReadStream(inputFile)
            .pipe(csv())
            .on('data', (row) => {
                if (row.sku && row.sku.trim()) {
                    skus.push(row.sku.trim());
                }
            })
            .on('end', () => {
                console.log(`📄 Read ${skus.length} SKUs from ${inputFile}`);
                resolve(skus);
            })
            .on('error', reject);
    });
}

function writeCSVFile(outputFile, results) {
    return new Promise((resolve, reject) => {
        const csvWriter = createCsvWriter({
            path: outputFile,
            header: [
                { id: 'sku', title: 'sku' },
                { id: 'variantId', title: 'variant_id' },
                { id: 'status', title: 'status' },
                { id: 'productTitle', title: 'product_title' }
            ]
        });
        
        csvWriter.writeRecords(results)
            .then(() => {
                console.log(`💾 Results written to ${outputFile}`);
                resolve();
            })
            .catch(reject);
    });
}

// Main processing function
async function processSKUs(skus, shopifyClient) {
    const results = [];
    const notFound = [];
    const batches = [];
    
    // Create batches
    for (let i = 0; i < skus.length; i += CONFIG.batchSize) {
        batches.push(skus.slice(i, i + CONFIG.batchSize));
    }
    
    console.log(`🔄 Processing ${skus.length} SKUs in ${batches.length} batches...`);
    
    for (let i = 0; i < batches.length; i++) {
        const batch = batches[i];
        console.log(`⏳ Processing batch ${i + 1}/${batches.length} (${batch.length} SKUs)...`);
        
        try {
            const variants = await shopifyClient.findVariantsBySKUs(batch);
            const foundSKUs = variants.map(v => v.sku);
            
            // Add found variants
            variants.forEach(variant => {
                results.push({
                    sku: variant.sku,
                    variantId: variant.variantId,
                    status: 'found',
                    productTitle: variant.productTitle
                });
            });
            
            // Add not found SKUs
            batch.forEach(sku => {
                if (!foundSKUs.includes(sku)) {
                    notFound.push(sku);
                    results.push({
                        sku: sku,
                        variantId: '',
                        status: 'not_found',
                        productTitle: ''
                    });
                }
            });
            
            console.log(`✅ Batch ${i + 1} complete: ${variants.length} found, ${batch.length - variants.length} not found`);
        } catch (error) {
            console.error(`❌ Error processing batch ${i + 1}:`, error.message);
            
            // Add batch SKUs as errors
            batch.forEach(sku => {
                results.push({
                    sku: sku,
                    variantId: '',
                    status: 'error',
                    productTitle: `Error: ${error.message}`
                });
            });
        }
    }
    
    return { results, notFound };
}

// Main function
async function main() {
    const args = process.argv.slice(2);
    
    if (args.length < 2) {
        console.error('Usage: node shopify-sku-lookup.js <input.csv> <output.csv>');
        console.error('');
        console.error('Environment variables required:');
        console.error('  SHOPIFY_STORE_DOMAIN=yourstore.myshopify.com');
        console.error('  SHOPIFY_ACCESS_TOKEN=your_admin_api_token');
        process.exit(1);
    }
    
    const inputFile = args[0];
    const outputFile = args[1];
    
    console.log('🚀 Shopify SKU to Variant ID Lookup Tool');
    console.log('==========================================');
    
    try {
        // Validate configuration
        validateConfig();
        
        // Read input CSV
        const skus = await readCSVFile(inputFile);
        if (skus.length === 0) {
            console.error('❌ No valid SKUs found in input file');
            process.exit(1);
        }
        
        // Initialize Shopify client
        const shopifyClient = new ShopifyClient();
        
        // Process SKUs
        const { results, notFound } = await processSKUs(skus, shopifyClient);
        
        // Write output CSV
        await writeCSVFile(outputFile, results);
        
        // Summary
        const found = results.filter(r => r.status === 'found').length;
        const errors = results.filter(r => r.status === 'error').length;
        
        console.log('');
        console.log('📊 Summary:');
        console.log(`  Total SKUs processed: ${skus.length}`);
        console.log(`  ✅ Found: ${found}`);
        console.log(`  ❌ Not found: ${notFound.length}`);
        console.log(`  ⚠️  Errors: ${errors}`);
        console.log('');
        console.log('✨ Processing complete!');
        
    } catch (error) {
        console.error('❌ Fatal error:', error.message);
        process.exit(1);
    }
}

// Run the script
if (require.main === module) {
    main().catch(console.error);
}

module.exports = {
    ShopifyClient,
    processSKUs,
    readCSVFile,
    writeCSVFile
};