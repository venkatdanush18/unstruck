#import <AppKit/AppKit.h>

static NSString *messageForStatus(int status) {
    switch (status) {
        case 10: return @"Node.js is not installed. Install version 18 or newer from nodejs.org, then open Unstruck again.";
        case 11: return @"Your Node.js is too old. Install version 18 or newer from nodejs.org, then open Unstruck again.";
        case 12: return @"Unstruck needs Google Chrome or Microsoft Edge. Install one of them in Applications, then open Unstruck again.";
        case 13: return @"Ports 4174 to 4179 are all in use by other programs. Close one of them, or restart your Mac, then try again.";
        case 14: return @"The Unstruck server did not start. Build the app again from the Unstruck folder, then retry.";
        case 15: return @"The browser could not be opened. Open Chrome or Edge once yourself, then open Unstruck again.";
        default: return [NSString stringWithFormat:@"The launcher stopped with code %d.", status];
    }
}

int main(void) {
    @autoreleasepool {
        NSString *launcherPath = [[[NSBundle mainBundle] resourcePath]
            stringByAppendingPathComponent:@"launch-unstruck.sh"];
        NSTask *task = [[NSTask alloc] init];
        task.executableURL = [NSURL fileURLWithPath:@"/bin/bash"];
        task.arguments = @[launcherPath];

        NSError *error = nil;
        if (![task launchAndReturnError:&error]) {
            [NSApplication sharedApplication];
            NSAlert *alert = [[NSAlert alloc] init];
            alert.messageText = @"Unstruck could not open";
            alert.informativeText = error.localizedDescription;
            [alert runModal];
            return 1;
        }

        [task waitUntilExit];
        if (task.terminationStatus != 0) {
            [NSApplication sharedApplication];
            NSAlert *alert = [[NSAlert alloc] init];
            alert.messageText = @"Unstruck could not open";
            alert.informativeText = messageForStatus(task.terminationStatus);
            [alert runModal];
        }
        return (int)task.terminationStatus;
    }
}
