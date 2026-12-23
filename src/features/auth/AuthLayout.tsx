import type { ReactNode } from 'react'
import { Box, Flex, HStack, Heading, Text, VStack } from '@chakra-ui/react'
import { Link as RouterLink } from 'react-router-dom'
import { BookMarked, Feather, ShieldCheck, Trophy } from 'lucide-react'
import { InstallAppPrompt } from './InstallAppPrompt'

const highlights = [
  { icon: Trophy, title: 'Celebrate the wins', text: 'Record achievements big and small, with photos and the story behind them.' },
  { icon: Feather, title: 'Reflect as you go', text: 'A private journal for the days, detours and turning points that shape you.' },
  { icon: ShieldCheck, title: 'Yours alone', text: 'Every entry is protected by row-level security. Nothing is ever public.' },
]

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
  showInstallPrompt = false,
}: {
  title: string
  subtitle?: string
  children: ReactNode
  footer?: ReactNode
  /** Offer the "Download the LifeLog app" link (login / sign-up screens). */
  showInstallPrompt?: boolean
}) {
  return (
    <Flex minH="100dvh" bg="bg">
      <Flex
        display={{ base: 'none', lg: 'flex' }}
        w="44%"
        maxW="620px"
        direction="column"
        justify="space-between"
        p="12"
        position="relative"
        overflow="hidden"
        bg="teal.900"
        color="teal.50"
        _dark={{ bg: 'teal.950' }}
        css={{
          backgroundImage:
            'radial-gradient(circle at 15% 10%, rgba(217,164,65,0.22), transparent 45%), radial-gradient(circle at 90% 90%, rgba(111,156,139,0.28), transparent 50%)',
        }}
      >
        <RouterLink to="/" aria-label="LifeLog home" style={{ textDecoration: 'none', color: 'inherit' }}>
          <HStack gap="2.5">
            <Box
              w="36px"
              h="36px"
              borderRadius="lg"
              bg="orange.300"
              color="teal.950"
              display="flex"
              alignItems="center"
              justifyContent="center"
            >
              <BookMarked size={19} aria-hidden="true" />
            </Box>
            <Text fontFamily="heading" fontSize="1.5rem" fontWeight="500" letterSpacing="-0.01em">
              LifeLog
            </Text>
          </HStack>
        </RouterLink>

        <VStack align="flex-start" gap="8" maxW="420px">
          <Heading
            as="p"
            fontFamily="heading"
            fontWeight="400"
            fontSize="2.9rem"
            lineHeight="1.14"
            letterSpacing="-0.02em"
            color="white"
          >
            A life worth living is worth remembering.
          </Heading>
          <VStack align="stretch" gap="5" mt="2">
            {highlights.map(({ icon: Icon, title: itemTitle, text }) => (
              <HStack key={itemTitle} align="flex-start" gap="3.5">
                <Box color="orange.300" mt="0.5" flexShrink={0}>
                  <Icon size={18} aria-hidden="true" />
                </Box>
                <Box>
                  <Text fontWeight="600" fontSize="sm" color="white">
                    {itemTitle}
                  </Text>
                  <Text fontSize="sm" color="teal.100" opacity="0.85" lineHeight="1.55">
                    {text}
                  </Text>
                </Box>
              </HStack>
            ))}
          </VStack>
        </VStack>

        <Text fontSize="xs" color="teal.200" opacity="0.75">
          Private by design · Your data stays yours
        </Text>
      </Flex>

      <Flex flex="1" align="center" justify="center" px={{ base: '5', sm: '8' }} py={{ base: '8', md: '12' }}>
        <Box w="100%" maxW="430px" className="ll-fade-up">
          <HStack display={{ base: 'flex', lg: 'none' }} gap="2.5" mb="8" justify="center">
            <Box
              w="34px"
              h="34px"
              borderRadius="lg"
              bg="teal.700"
              color="white"
              display="flex"
              alignItems="center"
              justifyContent="center"
            >
              <BookMarked size={18} aria-hidden="true" />
            </Box>
            <Text fontFamily="heading" fontSize="1.4rem" fontWeight="500">
              LifeLog
            </Text>
          </HStack>

          <VStack align="flex-start" gap="2" mb="7">
            <Heading
              as="h1"
              fontFamily="heading"
              fontWeight="500"
              fontSize={{ base: '2.1rem', md: '2.5rem' }}
              lineHeight="1.1"
              letterSpacing="-0.02em"
            >
              {title}
            </Heading>
            {subtitle ? (
              <Text color="fg.muted" fontSize="md" lineHeight="1.6">
                {subtitle}
              </Text>
            ) : null}
          </VStack>

          {showInstallPrompt ? <InstallAppPrompt /> : null}

          {children}

          {footer ? (
            <Box mt="7" pt="5" borderTopWidth="1px" borderColor="border.muted" fontSize="sm" color="fg.muted">
              {footer}
            </Box>
          ) : null}
        </Box>
      </Flex>
    </Flex>
  )
}
