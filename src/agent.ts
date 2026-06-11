import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { GoogleGenAI } from '@google/genai';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import readline from 'readline/promises';
import { stdin as input, stdout as output } from 'process';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function main() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error('Error: GEMINI_API_KEY environment variable is not set.');
    process.exit(1);
  }

  // Initialize Gemini Client
  const ai = new GoogleGenAI({ apiKey });

  // Initialize MCP Client
  const mcpClient = new Client({
    name: 'sales-pipeline-client',
    version: '1.0.0',
  });

  console.log('Connecting to MCP Server...');
  const transport = new StdioClientTransport({
    command: 'node',
    args: [path.resolve(__dirname, '../dist/server.js')],
  });

  await mcpClient.connect(transport);
  console.log('Connected.');

  // Retrieve tools from MCP Server
  const toolsResult = await mcpClient.listTools();
  const mappedTools = toolsResult.tools.map((tool) => ({
    name: tool.name,
    description: tool.description || '',
    parameters: tool.inputSchema as any,
  }));

  // Store conversation history
  const contents: any[] = [];

  // Helper for executing a turn
  async function runTurn(prompt: string) {
    console.log(`\n========================================`);
    console.log(`User Input: "${prompt}"`);
    console.log(`========================================`);
    
    contents.push({
      role: 'user',
      parts: [{ text: prompt }]
    });

    let keepRunning = true;
    let finalResponseText = '';

    while (keepRunning) {
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents,
        config: {
          systemInstruction: "You are a sales operations assistant. Always respond with a structured JSON object. For lists of deals, output a JSON object containing the list of deals. For updates, output a JSON object containing the status and details.",
          responseMimeType: "application/json",
          tools: [{ functionDeclarations: mappedTools as any }]
        }
      });

      const candidate = response.candidates?.[0];
      const responseContent = candidate?.content;

      // Check for function calls
      const functionCalls = response.functionCalls;
      if (functionCalls && functionCalls.length > 0) {
        // Append model's message with tool call to history
        if (responseContent) {
          contents.push(responseContent);
        }

        for (const call of functionCalls) {
          console.log(`Tool Call Name: ${call.name}`);
          console.log(`Arguments: ${JSON.stringify(call.args)}`);

          // Execute tool call on MCP Server
          const toolResult = await mcpClient.callTool({
            name: call.name!,
            arguments: call.args as any,
          }) as any;

          // Print raw JSON response to stdout
          const text = toolResult.content[0].text;
          console.log(`Raw JSON Response: ${text}`);

          // Add function response to history
          contents.push({
            role: 'user',
            parts: [{
              functionResponse: {
                name: call.name,
                response: JSON.parse(text)
              }
            }]
          });
        }
      } else {
        // Final response received
        if (responseContent) {
          contents.push(responseContent);
        }
        finalResponseText = (response.text as string) || '';
        keepRunning = false;
      }
    }

    console.log(`Agent Final JSON Response:\n${finalResponseText}`);
  }

  // Interactive CLI Loop
  const rl = readline.createInterface({ input, output });
  console.log('\nSales Pipeline Agent initialized. Type "exit" or "quit" to end the session.');

  try {
    while (true) {
      const query = await rl.question('\nPrompt the agent: ');
      const trimmed = query.trim();
      if (trimmed.toLowerCase() === 'exit' || trimmed.toLowerCase() === 'quit') {
        break;
      }
      if (!trimmed) {
        continue;
      }
      try {
        await runTurn(trimmed);
      } catch (err: any) {
        console.error('Error executing turn:', err.message || err);
      }
    }
  } finally {
    rl.close();
    console.log('\nClosing connection...');
    await mcpClient.close();
    console.log('Connection closed.');
  }
}

main().catch((error) => {
  console.error('Agent error:', error);
  process.exit(1);
});
