CC ?= gcc
CFLAGS ?= -std=c11 -O2 -g -Wall -Wextra -Werror -pedantic
CPPFLAGS := -D_POSIX_C_SOURCE=200809L -Iinclude
SRC := src/config.c src/arbiter.c src/names.c src/sha256.c src/log.c src/tractor.c

.PHONY: all test clean

all: build/test_core

build/test_core: $(SRC) tests/test_core.c
	mkdir -p build
	$(CC) $(CFLAGS) $(CPPFLAGS) -o $@ $(SRC) tests/test_core.c

test: build/test_core
	./build/test_core

clean:
	rm -rf build
