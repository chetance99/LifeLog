import { Box, Button, Circle, Heading, Text, VStack } from '@chakra-ui/react'
import { ArrowLeft, Compass, House, SearchX } from 'lucide-react'
import { Link as RouterLink, useNavigate } from 'react-router-dom'
import { useAuth } from '@/features/auth/AuthProvider'

export function NotFoundPage() {
  const navigate = useNavigate()
  const { status } = useAuth()
  const authenticated = status === 'authenticated'

  return (
    <VStack
      align="center"
      textAlign="center"
      justify="center"
      gap="5"
      py={{ base: '14', md: '24' }}
      px="4"
    >
      <Box position="relative">
        <Text
          fontFamily="heading"
          fontWeight="500"
          fontSize={{ base: '6rem', md: '9rem' }}
          lineHeight="0.9"
          letterSpacing="-0.04em"
          color="teal.700"
          _dark={{ color: 'teal.300' }}
          aria-hidden="true"
        >
          404
        </Text>
        <Circle
          size="12"
          bg="orange.300"
          color="teal.950"
          position="absolute"
          right="-6"
          bottom="-2"
          boxShadow="card"
          borderWidth="3px"
          borderColor="bg"
          aria-hidden="true"
        >
          <Compass size={22} />
        </Circle>
      </Box>

      <VStack gap="2" maxW="460px">
        <Heading
          as="h1"
          fontFamily="heading"
          fontWeight="500"
          fontSize={{ base: '1.9rem', md: '2.3rem' }}
          lineHeight="1.15"
          letterSpacing="-0.02em"
          color="fg"
        >
          This page isn’t in your story
        </Heading>
        <Text color="fg.muted" fontSize="md" lineHeight="1.65">
          The address may have changed, or the page was moved. Everything you’ve recorded is still safe — let’s get
          you back to somewhere familiar.
        </Text>
      </VStack>

      <VStack gap="3" mt="2" w={{ base: '100%', sm: 'auto' }}>
        <Button asChild colorPalette="teal" size="lg" w={{ base: '100%', sm: 'auto' }}>
          <RouterLink to={authenticated ? '/' : '/auth/sign-in'}>
            <House size={17} /> {authenticated ? 'Back to Home' : 'Go to sign in'}
          </RouterLink>
        </Button>
        <Button variant="ghost" size="sm" color="fg.muted" onClick={() => navigate(-1)}>
          <ArrowLeft size={15} /> Go back to the previous page
        </Button>
      </VStack>

      {authenticated ? (
        <Text fontSize="xs" color="fg.subtle" mt="2">
          <SearchX size={13} style={{ display: 'inline', marginRight: 5, verticalAlign: '-2px' }} aria-hidden="true" />
          Tip: use the navigation to jump to your Timeline, Journal, Goals or Memory Vault.
        </Text>
      ) : null}
    </VStack>
  )
}
