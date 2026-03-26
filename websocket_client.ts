import WebSocket from 'ws';
import fs from 'fs';

/**
 * Generate a skills summary using LM Studio
 */
async function generateSkillsSummary(resumePath: string, req: string): Promise<string> {
  const resume = JSON.parse(fs.readFileSync(resumePath, 'utf-8'));

  let promptDetails;
  if (req == 'skils') {
    promptDetails = 'technical skills in 64-256 characters. Focus on their main technical expertise and years of experience.';
  }
  if (req == 'experience') {
    promptDetails = 'work experience summary in 64-256 characters. Focus on their main achievements and roles.';
  }
  if (req == 'education') {
    promptDetails = 'education summary in 64-256 characters. Focus on their degrees, institutions, and relevant coursework.';
  }
  if (req == 'projects') {
    promptDetails = 'best project summary in 64-256 characters. Focus on the most impressive project, its impact, and technologies used.';
  }

  const prompt = `Based on this resume, write a concise summary of the person's ${promptDetails}

Resume:
Name: ${resume.basics.name}
Label: ${resume.basics.label}
Summary: ${resume.basics.summary}
Education: ${resume.education.map((e: any) => `${e.institution} (${e.startDate} - ${e.endDate}): ${e.area} - ${e.studyType}`).join('\n')}
Work Experience: ${resume.work.map((w: any) => `${w.position} at ${w.company} (${w.startDate} - ${w.endDate}): ${w.summary}`).join('\n')}

Skills:
${resume.skills.map((s: any) => `${s.name}: ${s.keywords.join(', ')}`).join('\n')}

Provide only the summary text, nothing else. Keep it between 64-256 characters.`;

  const response = await fetch('http://127.0.0.1:1234/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      // model: 'qwen/qwen3-14b',
      model: 'gemma-3-4b-it-qat',
      messages: [
        { role: 'user', content: prompt }
      ],
      temperature: 0.7,
      max_tokens: 1000
    })
  });

  const data = await response.json();
  let summary = data.choices[0].message.content.trim();

  console.log('Raw summary from LM Studio:', summary);

  let finalSummary = summary.substring(summary.indexOf('</think>') + 8).trim();

  // Ensure it's between 64-256 characters
  if (finalSummary.length < 64) {
    finalSummary = finalSummary + ' Specialized in building scalable systems.';
  }
  if (finalSummary.length > 256) {
    finalSummary = finalSummary.substring(0, 256);
  }

  return finalSummary;
}

const responses: { [key: string]: string } = {};

/**
 * Connect to a WebSocket and output all received messages.
 *
 * @param url - The WebSocket URL to connect to
 */
function connectAndListen(url: string): void {
  const ws = new WebSocket(url);

  ws.on('open', () => {
    console.log(`Connected to ${url}`);
  });

  ws.on('message', (data: WebSocket.Data) => {
    console.log('Received:', data.toString());
    processMessage(data.toString());
  });

  ws.on('error', (error: Error) => {
    console.error('Error:', error.message);
  });

  ws.on('close', () => {
    console.log('Connection closed');
  });

  function processMessage(message: string): void {
    try {
      const parsedMessage = JSON.parse(message);
      console.log('Parsed message type:', parsedMessage.type);
      const messages = parsedMessage.message.sort((a: any, b: any) => a.timestamp - b.timestamp);
      let sentence = '';
      for (const message of messages) {
        sentence += message.word + ' ';
      }

      // Add your logic to handle different message types here
      if (parsedMessage.type === 'challenge') {
        console.log('Challenge message:', sentence.trim());

        if (sentence.includes('Incoming vessel detected')) {
          const freq = sentence.match(/engineer, respond on frequency (\d+)/);
          const response = { type: "enter_digits", digits: `${freq![1]}` };
          ws.send(JSON.stringify(response));
          console.log('Sent:', JSON.stringify(response));
        }

        if (sentence.includes('Transmit your vessel authorization code')) {
          const code = parseInt('90ed32b5599aacf0', 16);
          const authResponse = { type: "enter_digits", digits: `90ed32b5599aacf0#` };
          ws.send(JSON.stringify(authResponse));
          console.log('Sent:', JSON.stringify(authResponse));
          // ws.send(JSON.stringify({ type: "speak_text", text: "#" }));
          // console.log('Sent:', JSON.stringify({ type: "speak_text", text: "#" }));
        }

        if (sentence.includes('transmit the result, followed by the pound key')) {
          console.log('Challenge requires calculation.');
          // example: "Navigational parameter required. Calculate the following course correction and transmit the result, followed by the pound key: Math.floor(((9538526 * 5125971) + (2572772 * 2246664) - (6515143 * 6239920)) / 8333212) % 8967"
          // another example: "Fusion reactor diagnostics. Compute the fuel consumption rate and transmit the result, followed by the pound key: (Math.floor((142664 * 152006) / (9784 + 8399)) + (49022 % 694)) % 6497"
          const match = sentence.match(/pound key: (.+)$/);
          if (match) {
            const formula = match[1].trim();
            console.log('Formula to calculate:', formula);
            const result = eval(formula);
            console.log('Calculated result:', result);
            const response = { type: "enter_digits", digits: `${result}#` };
            ws.send(JSON.stringify(response));
            console.log('Sent:', JSON.stringify(response));
          }
        }

        if (sentence.includes('Crew manifest')) {
          //example: "Crew manifest continued. Speak a summary of your crew member's skills based on the information in their resume, between 64 and 256 total characters."
          let rquestedSummaryType = '';
          if (sentence.includes('skills')) {
            rquestedSummaryType = 'skils';
          }
          if (sentence.includes('experience')) {
            rquestedSummaryType = 'experience';
          }
          if (sentence.includes('education')) {
            rquestedSummaryType = 'education';
          }
          if (sentence.includes('projects')) {
            rquestedSummaryType = 'projects';
          }
          generateSkillsSummary('./resume.json', rquestedSummaryType).then((summary) => {
            console.log('Generated summary:', summary);
            console.log('Summary length:', summary.length);
            const response = { type: "speak_text", text: summary };
            ws.send(JSON.stringify(response));
            console.log('Sent:', JSON.stringify(response));
            responses[rquestedSummaryType] = summary;
          }).catch((error) => {
            console.error('Error generating summary:', error);
          });
        }

        if (sentence.includes('Transmission verification')) {
          // example: "Transmission verification. Earlier you transmitted your crew member's education. Speak the 4th word of that transmission."
          const match = sentence.match(/ the (\d+)(?:st|nd|rd|th) word/);
          let sumtype = '';
          if (sentence.includes('skills')) {
            sumtype = 'skils';
          }
          if (sentence.includes('experience')) {
            sumtype = 'experience';
          }
          if (sentence.includes('education')) {
            sumtype = 'education';
          }
          if (sentence.includes('projects')) {
            sumtype = 'projects';
          }
          if (match) {
            const wordIndex = parseInt(match[1], 10);
            const summary = responses[sumtype];
            if (summary) {
              const words = summary.split(' ');
              const word = words[wordIndex - 1]; // Convert to 0-indexed
              const response = { type: "speak_text", text: word };
              ws.send(JSON.stringify(response));
              console.log('Sent:', JSON.stringify(response));
            }
          }
        }

        if (sentence.includes('Wikipedia')) {
          // example: "Cross-reference the knowledge archive: speak the 14th word in the entry summary for 'Voyager_1', which can be found using the /page/summary/{title} endpoint of the Wikipedia API."
          const entry = sentence.match(/'(.+)'/);
          const wordIndex = sentence.match(/(\d+)(?:st|nd|rd|th) word/);
          const wikiResponse = fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${entry![1]}`)
            .then(res => res.json())
            .then(data => {
              const summary = data.extract;
              const words = summary.split(' ');
              const wordIndexNumber = parseInt(wordIndex![1], 10);
              const word = words[wordIndexNumber - 1]; // Convert to 0-indexed
              console.log(`Wikipedia summary for ${entry![1]}:`, summary);
              console.log(`${wordIndex![1]}th word:`, word);
              const response = { type: "speak_text", text: word };
              ws.send(JSON.stringify(response));
              console.log('Sent:', JSON.stringify(response));
            })
            .catch(error => {
              console.error('Error fetching Wikipedia summary:', error);
            });
        }
      }
      
    } catch (error) {
      console.error('Failed to parse message:', error);
    }
  }
}

// Run the function
const url = 'wss://neonhealth.software/agent-puzzle/challenge';
connectAndListen(url);

// async function testLLM() {
//   generateSkillsSummary('./resume.json').then((summary) => {
//     console.log('Generated summary:', summary);
//     console.log('Summary length:', summary.length);
//   }).catch((error) => {
//     console.error('Error generating summary:', error);
//   });
// }
// testLLM();