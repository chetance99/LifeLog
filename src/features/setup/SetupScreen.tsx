import { Box, Button, Flex, Heading, HStack, Text, VStack } from '@chakra-ui/react'
import { BookMarked, Check, Database, ExternalLink, KeyRound, Terminal } from 'lucide-react'
import { Surface } from '@/components/ui/primitives'

const migrations = [
  '202612220001_schema.sql',
  '202612220002_functions.sql',
  '202612220003_rls.sql',
  '202612220004_storage.sql',
  '202612220005_seed.sql',
]

const envExample = `VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...`

const steps = [
  {
    icon: Database,
    title: 'Create a Supabase project',
    body: 'Any empty project on supabase.com works. LifeLog talks to Supabase directly — there is no separate server to deploy.',
  },
  {
    icon: Terminal,
    title: 'Apply the five migrations',
    body: 'In order, run every file in supabase/migrations from the SQL editor, or use the Supabase CLI with the command below.',
    code: 'supabase db push',
  },
  {
    icon: KeyRound,
    title: 'Add your publishable key locally',
    body: 'Copy .env.example to .env.local and paste the project URL and publishable (anon) key from Project Settings → API. Never use a service-role or secret key in this app.',
    code: envExample,
  },
  {
    icon: Check,
    title: 'Configure auth redirects and restart',
    body: 'Add this site’s URL (and /auth/callback and /auth/reset-password) to the Auth redirect allow-list, then restart the dev server or redeploy.',
  },
]

export function SetupScreen() {
  return (
    <Flex minH="100dvh" bg="bg" px={{ base: '4', sm: '8' }} py={{ base: '8', md: '14' }} justify="center">
      <Box w="100%" maxW="820px" className="ll-fade-up">
        <HStack gap="2.5" mb="8" justify="center">
          <Box
            w="36px"
            h="36px"
            borderRadius="lg"
            bg="teal.700"
            color="white"
            display="flex"
            alignItems="center"
            justifyContent="center"
          >
            <BookMarked size={19} aria-hidden="true" />
          </Box>
          <Text fontFamily="heading" fontSize="1.5rem" fontWeight="500">
            LifeLog
          </Text>
        </HStack>

        <VStack textAlign="center" gap="3" mb="8">
          <Box
            display="inline-flex"
            px="3"
            py="1"
            borderRadius="full"
            fontSize="xs"
            fontWeight="600"
            letterSpacing="0.08em"
            textTransform="uppercase"
            bg="bg.warning"
            color="fg.warning"
          >
            Setup required
          </Box>
          <Heading
            as="h1"
            fontFamily="heading"
            fontWeight="500"
            fontSize={{ base: '2.2rem', md: '3rem' }}
            lineHeight="1.08"
            letterSpacing="-0.025em"
          >
            Connect LifeLog to your Supabase project
          </Heading>
          <Text color="fg.muted" fontSize={{ base: 'md', md: 'lg' }} maxW="600px" lineHeight="1.6">
            LifeLog is a private, single-user journal with no demo data and no built-in accounts. Point it at your own
            Supabase project to bring it to life — it takes about five minutes.
          </Text>
        </VStack>

        <VStack align="stretch" gap="4">
          {steps.map((step, index) => {
            const Icon = step.icon
            return (
              <Surface key={step.title} p={{ base: '4', md: '5' }}>
                <HStack align="flex-start" gap="4">
                  <Box
                    w="9"
                    h="9"
                    borderRadius="lg"
                    bg="teal.subtle"
                    color="teal.fg"
                    display="flex"
                    alignItems="center"
                    justifyContent="center"
                    flexShrink={0}
                  >
                    <Icon size={17} aria-hidden="true" />
                  </Box>
                  <Box flex="1" minW="0">
                    <Text fontSize="xs" fontWeight="600" letterSpacing="0.08em" textTransform="uppercase" color="fg.subtle">
                      Step {index + 1}
                    </Text>
                    <Heading as="h2" fontFamily="heading" fontWeight="500" fontSize="1.3rem" mt="0.5" mb="1">
                      {step.title}
                    </Heading>
                    <Text color="fg.muted" fontSize="sm" lineHeight="1.65">
                      {step.body}
                    </Text>
                    {step.code ? (
                      <Box
                        as="pre"
                        mt="3"
                        px="3.5"
                        py="3"
                        bg="bg.subtle"
                        borderWidth="1px"
                        borderColor="border.muted"
                        borderRadius="lg"
                        fontSize="xs"
                        lineHeight="1.6"
                        overflowX="auto"
                        fontFamily="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
                      >
                        <code>{step.code}</code>
                      </Box>
                    ) : null}
                  </Box>
                </HStack>
              </Surface>
            )
          })}
        </VStack>

        <Surface mt="6" p={{ base: '4', md: '5' }} bg="bg.subtle">
          <Text fontSize="sm" fontWeight="600" mb="2">
            The migration files, applied in this order
          </Text>
          <VStack align="flex-start" gap="1" mb="4">
            {migrations.map((file) => (
              <Text key={file} fontSize="xs" color="fg.muted" fontFamily="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace">
                supabase/migrations/{file}
              </Text>
            ))}
          </VStack>
          <Text fontSize="sm" color="fg.muted" lineHeight="1.65">
            The full walkthrough — including redirect URLs, email templates and deployment — lives in the project
            README. Once the environment variables are in place, restart the dev server and this screen will be
            replaced by sign-in.
          </Text>
          <HStack mt="4" gap="3" wrap="wrap">
            <Button asChild size="sm" variant="outline">
              <a href="https://supabase.com/dashboard" target="_blank" rel="noreferrer noopener">
                Open Supabase dashboard <ExternalLink size={14} />
              </a>
            </Button>
          </HStack>
        </Surface>
      </Box>
    </Flex>
  )
}
