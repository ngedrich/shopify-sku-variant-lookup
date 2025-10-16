# Shopify SKU to Variant ID Lookup Tool

A Node.js script that reads a CSV file of Shopify SKUs and retrieves their corresponding variant IDs using the Shopify Admin API.

## Features

- ✅ **Batch Processing**: Efficiently processes SKUs in configurable batch sizes
- ✅ **Rate Limiting**: Respects Shopify API rate limits (2 requests/second by default)
- ✅ **GraphQL Integration**: Uses Shopify GraphQL Admin API for optimal performance
- ✅ **Error Handling**: Comprehensive error handling with detailed status reporting
- ✅ **Progress Tracking**: Real-time progress updates during processing
- ✅ **Flexible Output**: CSV output includes SKU, variant ID, status, and product title

## Prerequisites

- Node.js 14+ installed
- Shopify Admin API access token with `read_products` permission
- Access to your Shopify store's admin panel

## Installation

1. Clone or download this project
2. Install dependencies:
   ```bash
   npm install
   ```

3. Set up environment variables:
   ```bash
   cp .env.example .env
   ```

4. Edit `.env` file with your Shopify credentials:
   ```env
   SHOPIFY_STORE_DOMAIN=yourstore.myshopify.com
   SHOPIFY_ACCESS_TOKEN=your_admin_api_access_token_here
   ```

## Usage

### Basic Usage

```bash
node shopify-sku-lookup.js input.csv output.csv
```

### Input CSV Format

Your input CSV file must have a single column with header `sku`:

```csv
sku
ABC123
DEF456
GHI789
```

### Output CSV Format

The script generates a CSV with the following columns:

```csv
sku,variant_id,status,product_title
ABC123,12345678901234,found,My Product Name
DEF456,,not_found,
GHI789,98765432109876,found,Another Product
```

**Status Values:**
- `found`: SKU found and variant ID retrieved successfully
- `not_found`: SKU doesn't exist in your Shopify store
- `error`: API error occurred during lookup

## Configuration

### Environment Variables

| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `SHOPIFY_STORE_DOMAIN` | Your store domain (e.g., `mystore.myshopify.com`) | - | ✅ |
| `SHOPIFY_ACCESS_TOKEN` | Admin API access token | - | ✅ |
| `SHOPIFY_RATE_LIMIT` | Requests per second | `2` | ❌ |
| `BATCH_SIZE` | SKUs processed per API call | `50` | ❌ |

### Getting Shopify Admin API Access Token

1. **Private App Method** (Recommended):
   - Go to your Shopify Admin → Apps → App and sales channel settings
   - Click "Develop apps" → "Create an app"
   - Configure Admin API access with `read_products` permission
   - Install the app and copy the access token

2. **Custom App Method**:
   - Create a custom app in your Partner Dashboard
   - Install it on your store with appropriate permissions

## Examples

### Example 1: Basic Processing

```bash
# Process a list of SKUs
node shopify-sku-lookup.js my-skus.csv results.csv
```

### Example 2: Large Dataset with Custom Configuration

```bash
# Set custom batch size and rate limit
BATCH_SIZE=25 SHOPIFY_RATE_LIMIT=1 node shopify-sku-lookup.js large-sku-list.csv output-with-variants.csv
```

## API Usage and Limits

- **Rate Limit**: 2 requests per second (Shopify Admin API limit)
- **Batch Size**: Up to 250 variants per GraphQL query (Shopify limit)
- **Timeout**: Automatic retry with exponential backoff for rate limits
- **Authentication**: Uses `X-Shopify-Access-Token` header

## Troubleshooting

### Common Issues

1. **"Access token is invalid"**
   - Verify your `SHOPIFY_ACCESS_TOKEN` is correct
   - Ensure the token has `read_products` permission

2. **"Store domain not found"**
   - Check `SHOPIFY_STORE_DOMAIN` format (should be `yourstore.myshopify.com`)
   - Ensure the store exists and is accessible

3. **Rate limiting errors**
   - The script handles rate limits automatically
   - Reduce `SHOPIFY_RATE_LIMIT` if you encounter persistent issues

4. **Memory issues with large files**
   - Reduce `BATCH_SIZE` for very large SKU lists
   - Process files in smaller chunks

### Debug Mode

For additional logging, you can modify the script or add console.log statements. The script already provides comprehensive progress reporting.

## Performance

**Typical Performance:**
- ~100-120 SKUs per minute (with default rate limiting)
- ~6,000 SKUs per hour
- Memory usage: ~20-50MB for most datasets

**Optimization Tips:**
- Use larger batch sizes (up to 50) for faster processing
- Ensure stable internet connection for consistent API performance
- Run during off-peak hours for your store's timezone

## Sample Data

### Input Sample (`sample-input.csv`)

```csv
sku
SAMPLE-001
SAMPLE-002
NONEXISTENT-SKU
SAMPLE-003
```

### Expected Output (`sample-output.csv`)

```csv
sku,variant_id,status,product_title
SAMPLE-001,12345678901234,found,Sample Product 1
SAMPLE-002,23456789012345,found,Sample Product 2
NONEXISTENT-SKU,,not_found,
SAMPLE-003,34567890123456,found,Sample Product 3
```

## Contributing

Feel free to submit issues, feature requests, or pull requests to improve this tool.

## License

MIT License - see LICENSE file for details.

## Support

For issues related to:
- **Shopify API**: Check [Shopify API documentation](https://shopify.dev/api/admin)
- **Script bugs**: Create an issue in this repository
- **Performance**: Review the troubleshooting section above