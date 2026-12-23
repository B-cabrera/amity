import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useRef } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useHomeQuery } from '@/api/home';
import { useMessagesQuery, useSendMessage } from '@/api/messages';
import { useProfileQuery } from '@/api/profile';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { ChatHeader } from '@/features/chat/ChatHeader';
import { Composer } from '@/features/chat/Composer';
import { groupMessages, type ChatRow } from '@/features/chat/grouping';
import { flattenMessages, messageKey } from '@/features/chat/messageCache';
import { ChatMessageRow } from '@/features/chat/ChatMessageRow';
import { useLiveMessages } from '@/features/chat/useLiveMessages';

export default function Chat() {
  const { conversationId } = useLocalSearchParams<{ conversationId: string }>();
  const { data: home } = useHomeQuery();
  const { data: profile } = useProfileQuery();
  const messages = useMessagesQuery(conversationId);
  const { send: sendMessage, retry } = useSendMessage(conversationId, profile?.id);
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

  const pod = home?.pod?.conversationId === conversationId ? home.pod : undefined;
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

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top', 'bottom']}>
      <ChatHeader pod={pod} />
      <KeyboardAvoidingView behavior="padding" automaticOffset style={{ flex: 1 }}>
        <View className="flex-1">
          {messages.isPending ? (
            <View className="flex-1 items-center justify-center">
              <ActivityIndicator />
            </View>
          ) : messages.isError ? (
            <View className="flex-1 items-center justify-center gap-3 p-6">
              <Text className="text-center text-muted-foreground">{"Couldn't load the chat."}</Text>
              <Button variant="outline" onPress={() => void messages.refetch()}>
                <Text>Try again</Text>
              </Button>
            </View>
          ) : rows.length === 0 ? (
            // outside the list: an inverted list would show its empty component upside down
            <View className="flex-1 items-center justify-center p-6">
              <Text className="text-center text-muted-foreground">Say hi to your pod!</Text>
            </View>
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
        <Composer onSend={send} ready={messages.isSuccess && profile !== undefined} />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
