import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { ApiError } from '@/api/ApiError';
import { useHomeQuery } from '@/api/home';
import { useMessagesQuery, useSendMessage } from '@/api/messages';
import { useProfileQuery } from '@/api/profile';
import { queryKeys } from '@/api/queryKeys';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { ChatHeader } from '@/features/chat/ChatHeader';
import { ChatMessageRow } from '@/features/chat/ChatMessageRow';
import { Composer } from '@/features/chat/Composer';
import { groupMessages, type ChatRow } from '@/features/chat/grouping';
import { IntroGate } from '@/features/chat/IntroGate';
import { flattenMessages, messageKey } from '@/features/chat/messageCache';
import { PicksSheet } from '@/features/chat/PicksSheet';
import { chatAccess, isIntroRequired, isPodEnded } from '@/features/chat/pod';
import { PodMenu } from '@/features/chat/PodMenu';
import { useLiveMessages } from '@/features/chat/useLiveMessages';
import { useNow } from '@/features/chat/useNow';
import { setOpenConversation } from '@/features/push/openConversation';

export default function Chat() {
  const { conversationId } = useLocalSearchParams<{ conversationId: string }>();
  const queryClient = useQueryClient();
  const home = useHomeQuery();
  const { data: profile } = useProfileQuery();
  const now = useNow();
  const [endedLocally, setEndedLocally] = useState(false);
  const [picking, setPicking] = useState(false);

  // pushes for this chat don't show a banner while it's on screen
  useFocusEffect(useCallback(() => setOpenConversation(conversationId), [conversationId]));

  // the messages query only starts once the home query says the chat is unlocked (or over)
  const accessInput = { home: home.data, conversationId, endedLocally, now };
  const { state: homeState } = chatAccess({ ...accessInput, introRequired: false });
  const messages = useMessagesQuery(conversationId, {
    enabled: homeState === 'chat' || homeState === 'ended',
  });
  const introRequired = isIntroRequired(messages.error);
  const access = chatAccess({ ...accessInput, introRequired });

  // the server says the intro is missing; the cached home is out of date
  useEffect(() => {
    if (introRequired) void queryClient.invalidateQueries({ queryKey: queryKeys.me.home });
  }, [introRequired, queryClient]);

  const onRejected = useCallback(
    (error: ApiError) => {
      if (isPodEnded(error)) setEndedLocally(true);
      if (isPodEnded(error) || isIntroRequired(error)) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.me.home });
      }
      if (isIntroRequired(error)) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.messages(conversationId) });
      }
    },
    [queryClient, conversationId],
  );
  const { send: sendMessage, retry } = useSendMessage(conversationId, profile?.id, onRejected);
  const listRef = useRef<FlashListRef<ChatRow>>(null);

  // the list is inverted, so offset 0 is the newest message
  const send = useCallback(
    (text: string) => {
      sendMessage(text);
      listRef.current?.scrollToOffset({ offset: 0, animated: true });
    },
    [sendMessage],
  );
  useLiveMessages(conversationId, messages.isSuccess);

  // intros picked up by a catch-up fetch don't refresh home, so check who can be picked now
  const openPicks = useCallback(() => {
    setPicking(true);
    void queryClient.invalidateQueries({ queryKey: queryKeys.me.home });
  }, [queryClient]);

  const pod = access.state === 'gate' || access.state === 'chat' ? access.pod : undefined;
  const members = useMemo(() => new Map(pod?.members.map((m) => [m.id, m])), [pod]);
  const rows = useMemo(
    () => groupMessages(flattenMessages(messages.data), profile?.id),
    [messages.data, profile?.id],
  );

  const { hasNextPage, isFetchingNextPage, fetchNextPage } = messages;
  const loadOlder = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const renderItem = useCallback(
    ({ item }: { item: ChatRow }) => (
      <ChatMessageRow
        row={item}
        sender={item.message.senderId ? members.get(item.message.senderId) : undefined}
        onRetry={retry}
      />
    ),
    [members, retry],
  );

  const ended = access.state === 'ended';
  const header = (
    <ChatHeader
      pod={pod}
      actions={
        pod ? <PodMenu pod={pod} onPick={access.state === 'chat' ? openPicks : undefined} /> : null
      }
    />
  );

  if (access.state === 'loading') {
    return (
      <SafeAreaView className="flex-1 bg-background" edges={['top', 'bottom']}>
        {header}
        {home.isError ? (
          <Centered>
            <Text className="text-center text-muted-foreground">{"Couldn't load your pod."}</Text>
            <Button variant="outline" onPress={() => void home.refetch()}>
              <Text>Try again</Text>
            </Button>
          </Centered>
        ) : (
          <Centered>
            <ActivityIndicator />
          </Centered>
        )}
      </SafeAreaView>
    );
  }

  if (access.state === 'gate') {
    return (
      <SafeAreaView className="flex-1 bg-background" edges={['top', 'bottom']}>
        {header}
        <IntroGate pod={access.pod} myId={profile?.id} now={now} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top', 'bottom']}>
      {header}
      <KeyboardAvoidingView behavior="padding" automaticOffset style={{ flex: 1 }}>
        <View className="flex-1">
          {ended && introRequired ? (
            // they never unlocked this pod's chat, and now it's over
            <Centered>
              <Text className="text-center text-muted-foreground">This pod has ended.</Text>
            </Centered>
          ) : messages.isPending ? (
            <Centered>
              <ActivityIndicator />
            </Centered>
          ) : messages.isError ? (
            <Centered>
              <Text className="text-center text-muted-foreground">{"Couldn't load the chat."}</Text>
              <Button variant="outline" onPress={() => void messages.refetch()}>
                <Text>Try again</Text>
              </Button>
            </Centered>
          ) : rows.length === 0 ? (
            // outside the list: an inverted list would show its empty component upside down
            <Centered>
              <Text className="text-center text-muted-foreground">
                {ended ? 'No messages.' : 'Say hi to your pod!'}
              </Text>
            </Centered>
          ) : (
            <FlashList
              ref={listRef}
              data={rows}
              inverted
              // keeping the old content in place would push a new message under the composer;
              // inverted, the newest message already sits at offset 0
              maintainVisibleContentPosition={{ disabled: true }}
              keyExtractor={(row) => messageKey(row.message)}
              getItemType={(row) =>
                row.message.kind === 'system' || row.message.kind === 'prompt'
                  ? row.message.kind
                  : row.mine
                    ? 'mine'
                    : 'theirs'
              }
              renderItem={renderItem}
              onEndReached={loadOlder}
              onEndReachedThreshold={0.5}
              keyboardDismissMode="interactive"
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingVertical: 12 }}
              ListFooterComponent={
                isFetchingNextPage ? <ActivityIndicator className="py-3" /> : null
              }
            />
          )}
        </View>
        {ended ? (
          <View className="border-t border-border bg-muted px-4 py-2">
            <Text className="text-center text-sm font-medium text-muted-foreground">
              This pod has ended. The chat is read-only.
            </Text>
          </View>
        ) : null}
        <Composer
          onSend={send}
          ready={messages.isSuccess && profile !== undefined}
          disabled={ended}
        />
      </KeyboardAvoidingView>
      {access.state === 'chat' ? (
        <PicksSheet
          pod={access.pod}
          myId={profile?.id}
          visible={picking}
          onClose={() => setPicking(false)}
        />
      ) : null}
    </SafeAreaView>
  );
}

function Centered({ children }: { children: ReactNode }) {
  return <View className="flex-1 items-center justify-center gap-3 p-6">{children}</View>;
}
