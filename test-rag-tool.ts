import { SearchServiceClient } from '@google-cloud/discoveryengine';

// ─── Configuration (mirrors rag-tool.ts) ───────────────────────────────────
const PROJECT_ID = process.env.PROJECT_ID || 'sandcastle-401718';
const LOCATION = 'global';
const COLLECTION_ID = 'default_collection';
const DATA_STORE_ID = 'docs-afp-capital_1770898712896';
const SERVING_CONFIG_ID = 'default_config';
const apiEndpoint = 'discoveryengine.googleapis.com';

// ─── Test queries ──────────────────────────────────────────────────────────
const TEST_QUERIES = [
    '¿Qué es el Bono de Reconocimiento?',
    '¿Cómo puedo obtener un Certificado de Saldo?',
    '¿Qué es la Cuenta 2?',
];

// ─── Colors for terminal output ────────────────────────────────────────────
const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const YELLOW = '\x1b[33m';
const CYAN = '\x1b[36m';
const DIM = '\x1b[2m';
const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';

interface TestResult {
    query: string;
    passed: boolean;
    resultCount: number;
    hasContent: boolean;
    error?: string;
    durationMs: number;
}

async function runRagTest(): Promise<void> {
    console.log(`\n${BOLD}${CYAN}╔══════════════════════════════════════════════════╗${RESET}`);
    console.log(`${BOLD}${CYAN}║    🔍  RAG Tool Health Check (Chunk Mode)        ║${RESET}`);
    console.log(`${BOLD}${CYAN}╚══════════════════════════════════════════════════╝${RESET}\n`);

    // 1️⃣  Test client initialization
    console.log(`${BOLD}1️⃣  Initializing Discovery Engine client...${RESET}`);
    let searchClient: SearchServiceClient;
    try {
        searchClient = new SearchServiceClient({ apiEndpoint });
        console.log(`   ${GREEN}✅ Client created successfully${RESET}\n`);
    } catch (err) {
        console.error(`   ${RED}❌ Failed to create client: ${err}${RESET}`);
        process.exit(1);
    }

    // 2️⃣  Build serving config path
    console.log(`${BOLD}2️⃣  Building serving config path...${RESET}`);
    const servingConfig = searchClient.projectLocationCollectionDataStoreServingConfigPath(
        PROJECT_ID, LOCATION, COLLECTION_ID, DATA_STORE_ID, SERVING_CONFIG_ID
    );
    console.log(`   ${DIM}Path: ${servingConfig}${RESET}\n`);

    // 3️⃣  Run test queries in CHUNKS mode
    console.log(`${BOLD}3️⃣  Running ${TEST_QUERIES.length} test queries (searchResultMode: CHUNKS)...${RESET}\n`);

    const results: TestResult[] = [];

    for (const query of TEST_QUERIES) {
        console.log(`${CYAN}   ─── Query: "${query}" ───${RESET}`);
        const start = Date.now();

        try {
            const request = {
                pageSize: 5,
                query,
                servingConfig,
                contentSearchSpec: {
                    searchResultMode: 'CHUNKS' as const,
                },
            };

            const response = await searchClient.search(request, { autoPaginate: false });
            const rawResponse = response[2];
            const searchResults = rawResponse?.results || [];
            const durationMs = Date.now() - start;

            let hasContent = false;
            const previews: string[] = [];

            for (const result of searchResults as any[]) {
                const chunk = result?.chunk;
                const content = chunk?.content || '';
                const score = chunk?.relevanceScore;
                const docTitle = chunk?.documentMetadata?.title || chunk?.documentMetadata?.uri || '';

                if (content) {
                    hasContent = true;
                    const clean = content.trim();
                    previews.push(
                        `${DIM}   📄 [score: ${score?.toFixed(3) ?? 'N/A'}] ${docTitle}${RESET}\n` +
                        `${DIM}      "${clean.length > 150 ? clean.slice(0, 150) + '…' : clean}"${RESET}`
                    );
                }
            }

            const passed = searchResults.length > 0 && hasContent;
            results.push({ query, passed, resultCount: searchResults.length, hasContent, durationMs });

            const icon = passed ? `${GREEN}✅` : `${RED}❌`;
            console.log(`   ${icon} ${searchResults.length} chunks | has content: ${hasContent ? 'yes' : 'no'} | ${durationMs}ms${RESET}`);

            // Show first 2 previews
            for (const p of previews.slice(0, 2)) {
                console.log(p);
            }
            if (previews.length > 2) {
                console.log(`${DIM}   ... and ${previews.length - 2} more chunks${RESET}`);
            }
            console.log();

        } catch (error) {
            const durationMs = Date.now() - start;
            const errorMsg = error instanceof Error ? error.message : String(error);
            results.push({ query, passed: false, resultCount: 0, hasContent: false, error: errorMsg, durationMs });
            console.log(`   ${RED}❌ Error (${durationMs}ms): ${errorMsg}${RESET}\n`);
        }
    }

    // 4️⃣  Summary
    const passed = results.filter(r => r.passed).length;
    const failed = results.filter(r => !r.passed).length;
    const avgMs = Math.round(results.reduce((s, r) => s + r.durationMs, 0) / results.length);

    console.log(`${BOLD}${CYAN}╔══════════════════════════════════════════════════╗${RESET}`);
    console.log(`${BOLD}${CYAN}║    📊  Summary                                   ║${RESET}`);
    console.log(`${BOLD}${CYAN}╚══════════════════════════════════════════════════╝${RESET}`);
    console.log(`   ${GREEN}Passed: ${passed}${RESET}  |  ${failed > 0 ? RED : GREEN}Failed: ${failed}${RESET}  |  ${YELLOW}Avg latency: ${avgMs}ms${RESET}`);
    console.log(`   Content present: ${results.filter(r => r.hasContent).length}/${results.length}`);

    if (failed === 0) {
        console.log(`\n   ${GREEN}${BOLD}🎉 All checks passed — RAG tool with chunks is working!${RESET}\n`);
    } else {
        console.log(`\n   ${RED}${BOLD}⚠️  Some checks failed — review errors above.${RESET}\n`);
        process.exit(1);
    }
}

runRagTest().catch((err) => {
    console.error(`${RED}Fatal error: ${err}${RESET}`);
    process.exit(1);
});
