import { SearchServiceClient } from '@google-cloud/discoveryengine';
import { FunctionTool } from '@google/adk';
import { z } from 'zod';

// Configuration
const PROJECT_ID = process.env.PROJECT_ID || 'sandcastle-401718';
const LOCATION = 'global';
const COLLECTION_ID = 'default_collection';
const DATA_STORE_ID = 'docs-afp-capital_1770898712896';
const SERVING_CONFIG_ID = 'default_config';

// For global location, use the default endpoint
const apiEndpoint = 'discoveryengine.googleapis.com';

// Instantiate the Discovery Engine Search client
const searchClient = new SearchServiceClient({ apiEndpoint });

/**
 * RAG Retrieval Tool for querying AFP Capital documentation
 * Uses Vertex AI Search (Discovery Engine) to search through indexed documents
 */
export const ragRetrievalTool = new FunctionTool({
    name: 'retrieve_afp_capital_info',
    description: 'Retrieves relevant information from AFP Capital documentation about Chilean pension system topics including advisory services, bonds, certificates, and account types. Use this tool to get accurate information before answering user questions.',
    parameters: z.object({
        query: z.string().describe('The user\'s question or search query in Spanish'),
    }),
    execute: async ({ query }) => {
        try {
            // Build the serving config resource name
            const servingConfig = searchClient.projectLocationCollectionDataStoreServingConfigPath(
                PROJECT_ID,
                LOCATION,
                COLLECTION_ID,
                DATA_STORE_ID,
                SERVING_CONFIG_ID
            );

            const request = {
                pageSize: 5,
                query: query,
                servingConfig: servingConfig,
                contentSearchSpec: {
                    searchResultMode: 'CHUNKS' as const,
                },
            };

            // Perform the search — disable autoPaginate to avoid iterating all pages
            const response = await searchClient.search(request, {
                autoPaginate: false,
            });

            // response is [results, nextPageRequest, rawResponse]
            const rawResponse = response[2];
            const results = rawResponse?.results || [];

            if (results.length === 0) {
                return {
                    status: 'no_results',
                    message: 'No se encontró información relevante en la documentación de AFP Capital.',
                    contexts: []
                };
            }

            // Format results — using chunk mode for actual text content
            const formattedContexts = results.map((result: any, index: number) => {
                const chunk = result.chunk;
                const text = chunk?.content || '';
                const docMeta = chunk?.documentMetadata;
                const title = docMeta?.title || docMeta?.uri || chunk?.name || '';
                const source = docMeta?.uri || title || 'AFP Capital Documentation';
                const relevanceScore = chunk?.relevanceScore ?? null;

                return {
                    index: index + 1,
                    text,
                    source,
                    title,
                    relevanceScore,
                };
            });

            return {
                status: 'success',
                message: `Se encontraron ${results.length} resultados relevantes de documentación.`,
                contexts: formattedContexts,
                // Provide concatenated text for easy consumption
                retrievedText: formattedContexts
                    .map((c: any) => c.text)
                    .filter((t: string) => t)
                    .join('\n\n---\n\n')
            };

        } catch (error) {
            console.error('Error in Vertex AI Search retrieval:', error);
            return {
                status: 'error',
                message: `Error al recuperar información: ${error instanceof Error ? error.message : 'Unknown error'}`,
                contexts: []
            };
        }
    }
});
