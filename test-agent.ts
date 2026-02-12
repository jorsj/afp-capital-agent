import { rootAgent } from './agent';

async function testAgent() {
    console.log('🤖 Testing AFP Capital ADK Agent\n');

    const testQuestions = [
        '¿Qué es el Giro Diferido?',
        '¿Qué es el Bono de Reconocimiento?',
        '¿Cómo puedo obtener un Certificado de Saldo?'
    ];

    for (const question of testQuestions) {
        console.log(`\n${'='.repeat(60)}`);
        console.log(`❓ Question: ${question}`);
        console.log('='.repeat(60));

        try {
            const response = await rootAgent.run(question);
            console.log(`\n✅ Response:\n${response}\n`);
        } catch (error) {
            console.error(`\n❌ Error: ${error instanceof Error ? error.message : 'Unknown error'}\n`);
        }
    }
}

testAgent().catch(console.error);
